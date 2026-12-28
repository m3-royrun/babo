/* 05c-deck-image.js：デッキ画像（全部のゲームで共通）
 * ゲームごとの色と内訳は、それぞれのデッキのファイルの DIMG に書く
 *   { main 帯の色, rgb 同じ色の「r,g,b」, gold キーカード, bg 地, line 上の線の右はし, font 書体,
 *     tally(k) → [[枚数, 色, 名前]…] 色ごとの枚数（書くと、segs の内訳バーのかわりに出る）, side(c)・sideCol(c) 別に出すカード（DV.side）の説明と色,
 *     stats(k) → [[数, 英語]…], segs(d, k, list) → [[枚数, 色, 名前, 文字色?]…], cols(c, d) → カードの下の帯の色（1〜2色）, sub(c) → 絵がないカードの説明 } */
/* all=false（まとめて表示）：同じカードは1枚にまとめて「×枚数」を付ける。all=true（通常表示）：全部並べる
 * 見た目：黒っぽい地にスピード線と斜めの帯。上にデッキ名・枚数・内訳バー・キーカード */
/* own=true：持っている枚数（16p-own.js）を、カードの右上に「所持 n」（足りていれば緑、足りなければ橙）、下に合計で出す */
/* 画像の細かさ：下の寸法（横1200）の何倍で描くか。カードの絵の元の大きさ（横480）を生かせるところまで大きくする
 * スマホで作れなくならないように、全体の大きさには上限をつける */
const DIMG_SCALE = 3.4,
  DIMG_MAX = 14e6;
async function deckImage(d, noImg, all = false, own = false) {
  const V = DIMG;
  const isSide = c => !!DV.side?.is(c),
    sides = deckCards(d).filter(isSide), /* 上に分けて出すカード（にじるーむのチャンネル） */
    list = deckCards(d).filter(c => !isSide(c));
  const uniq = all ? list.flatMap(c => Array(d.cards[c.id]).fill(c)) : list;
  const k = deckCheck(d),
    kk = isSide(keyCard(d) || {}) ? keyCard({ ...d, key: '', cards: Object.fromEntries(list.map(c => [c.id, d.cards[c.id]])) }) : keyCard(d);
  const n = uniq.length;
  const W = 1200,
    pad = 40,
    gap = all ? 10 : 16,
    cols = all ? 10 : Math.min(10, Math.max(5, Math.ceil(n / 2)));
  const cw = (W - pad * 2 - gap * (cols - 1)) / cols,
    chh = (cw * 88) / 63;
  const rows = Math.max(1, Math.ceil(n / cols)),
    tally = V.tally?.(k) || [], /* 色ごとの枚数 */
    top = 268, /* 見出しの下の端 */
    sideH = sides.length ? 262 : 0,
    head = top + sideH,
    foot = 70;
  const H = Math.round(head + rows * chh + (rows - 1) * gap + foot);
  const RED = V.main,
    GOLD = V.gold,
    F = V.font;
  const cv = document.createElement('canvas');
  const S = Math.min(DIMG_SCALE, Math.sqrt(DIMG_MAX / (W * H)));
  cv.width = Math.round(W * S);
  cv.height = Math.round(H * S);
  const x = cv.getContext('2d');
  x.scale(cv.width / W, cv.height / H);
  x.imageSmoothingQuality = 'high';
  /* 影のぼかしとずれは、拡大に合わせてくれないので自分で掛ける */
  const shadow = (col, blur, dy = 0) => {
    x.shadowColor = col;
    x.shadowBlur = blur * S;
    x.shadowOffsetY = dy * S;
  };
  const imgs = new Map();
  if (!noImg)
    await Promise.all(
      [...sides, ...list].map(async c => imgs.set(c.id, IMG[c.id] ? await loadImgEl(IMG[c.id]) : null)),
    );
  const poly = pts => {
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
  };

  /* ── 背景：ほぼ黒 → 右上に赤い光、左下にうっすら白い光 ── */
  x.fillStyle = V.bg;
  x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W * 0.88, -40, 0, W * 0.88, -40, 760);
  g.addColorStop(0, `rgba(${V.rgb},.42)`);
  g.addColorStop(1, `rgba(${V.rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(0, H, 0, 0, H, 700);
  g.addColorStop(0, 'rgba(255,255,255,.07)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  /* スピード線（斜めの細い線） */
  x.save();
  x.strokeStyle = 'rgba(255,255,255,.035)';
  x.lineWidth = 2;
  x.beginPath();
  for (let i = -H; i < W + H; i += 24) {
    x.moveTo(i, H);
    x.lineTo(i + H * 0.45, 0);
  }
  x.stroke();
  x.restore();
  /* 網点（右上ほど大きく） */
  x.fillStyle = 'rgba(255,255,255,.09)';
  for (let gy = 8; gy < top; gy += 16)
    for (let gx = W - 520; gx < W; gx += 16) {
      const r = 3.6 * ((gx - (W - 520)) / 520) * (1 - gy / top);
      if (r < 0.4) continue;
      x.beginPath();
      x.arc(gx + ((gy / 16) % 2) * 8, gy, r, 0, Math.PI * 2);
      x.fill();
    }
  /* 赤い斜めの帯（キーカードの後ろ） */
  const sl = 0.42;
  const band = (x0, w, col, a) => {
    x.save();
    x.globalAlpha = a;
    x.fillStyle = col;
    poly([
      [x0, 0],
      [x0 + w, 0],
      [x0 + w - top * sl, top],
      [x0 - top * sl, top],
    ]);
    x.fill();
    x.restore();
  };
  band(W - 250, 120, RED, 0.95);
  band(W - 110, 18, '#fff', 0.9);
  band(W - 80, 8, RED, 0.7);
  band(W - 360, 10, '#fff', 0.25);
  /* 上の赤いライン */
  g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, RED);
  g.addColorStop(1, V.line);
  x.fillStyle = g;
  x.fillRect(0, 0, W, 6);

  /* 持っている枚数の札（右上の角 rx, ry に、高さ h で） */
  const ownTag = (c, rx, ry, h) => {
    const v = Own.num(c.id),
      t = `所持 ${v}`;
    x.save();
    x.font = `800 ${Math.round(h * 0.66)}px ${F}`;
    const w = x.measureText(t).width + h * 0.6;
    shadow('rgba(0,0,0,.6)', 8, 2);
    rrect(x, rx - w, ry, w, h, h / 2);
    x.fillStyle = v >= d.cards[c.id] ? '#15803d' : '#b45309';
    x.fill();
    x.shadowColor = 'transparent';
    x.lineWidth = 2;
    x.strokeStyle = '#fff';
    x.stroke();
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t, rx - w / 2, ry + h / 2 + 1);
    x.restore();
  };

  /* ── 見出し ── */
  x.textBaseline = 'alphabetic';
  x.textAlign = 'left';
  /* 「DECK LIST」の赤い斜めタグ */
  x.font = `800 italic 18px ${F}`;
  const tag = all ? `DECK LIST · ${DECK_N}` : 'DECK LIST';
  const tw = x.measureText(tag).width + 34;
  x.fillStyle = RED;
  poly([
    [pad + 8, 30],
    [pad + tw + 8, 30],
    [pad + tw, 58],
    [pad, 58],
  ]);
  x.fill();
  x.fillStyle = '#fff';
  x.fillText(tag, pad + 17, 51);
  /* デッキ名：入る大きさまで小さくして、少し斜めに */
  const nameW = W - pad * 2 - 210;
  let fs = 58;
  x.font = `800 ${fs}px ${F}`;
  while (fs > 32 && x.measureText(String(d.name)).width > nameW) {
    fs -= 2;
    x.font = `800 ${fs}px ${F}`;
  }
  x.save();
  x.translate(pad, 84 + fs * 0.88);
  x.transform(1, 0, -0.14, 1, 0, 0);
  shadow(`rgba(${V.rgb},.55)`, 24);
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  wrapText(x, d.name, 0, 0, nameW, fs, 1);
  x.restore();
  /* 数字：CARDS / CHARA / EVENT */
  const stats = [[k.n, 'CARDS'], ...V.stats(k)];
  let sx = pad;
  const sy = 196;
  stats.forEach(([v, l], i) => {
    x.font = `800 italic 38px ${F}`;
    x.fillStyle = i ? '#fff' : RED;
    x.textBaseline = 'alphabetic';
    x.fillText(String(v), sx, sy);
    const vw = x.measureText(String(v)).width;
    x.font = `800 14px ${F}`;
    x.fillStyle = '#a1a1aa';
    x.fillText(l, sx + vw + 8, sy - 3);
    sx += vw + 8 + x.measureText(l).width + 30;
    if (i < stats.length - 1) {
      x.fillStyle = 'rgba(255,255,255,.18)';
      poly([
        [sx - 13, sy - 34],
        [sx - 10, sy - 34],
        [sx - 18, sy + 2],
        [sx - 21, sy + 2],
      ]);
      x.fill();
    }
  });
  /* 内訳バー（役割・色など） */
  const segs = V.segs?.(d, k, list) || [];
  const tot = segs.reduce((a, s) => a + s[0], 0) || 1;
  const bx = pad,
    by = 220,
    bw = W - pad * 2 - 210,
    bh = 26;
  x.save();
  rrect(x, bx, by, bw, bh, 6);
  x.clip();
  x.fillStyle = 'rgba(255,255,255,.08)';
  if (segs.length || !tally.length) x.fillRect(bx, by, bw, bh);
  let px = bx;
  x.font = `700 14px 'Noto Sans JP', sans-serif`;
  x.textBaseline = 'middle';
  for (const [v, col, nm, ink] of segs) {
    const w = (bw * v) / tot;
    x.fillStyle = col;
    x.fillRect(px, by, w + 1, bh);
    x.fillStyle = ink || '#fff';
    const t1 = `${nm} ${v}`,
      t2 = String(v);
    const t = x.measureText(t1).width + 14 < w ? t1 : x.measureText(t2).width + 8 < w ? t2 : '';
    if (t) x.fillText(t, px + 7, by + bh / 2 + 1);
    px += w;
    /* 区切り */
    x.fillStyle = 'rgba(11,11,14,.9)';
    x.fillRect(px - 1, by, 2, bh);
  }
  x.restore();
  /* キーカード（右上・少し傾けて金の光） */
  if (kk) {
    const kw = 132,
      kh = (kw * 88) / 63,
      kx = W - pad - kw / 2 - 14,
      ky = 34 + kh / 2;
    x.save();
    x.translate(kx, ky);
    x.rotate(0.07);
    shadow('rgba(255,196,0,.6)', 30);
    rrect(x, -kw / 2, -kh / 2, kw, kh, 10);
    x.fillStyle = '#2a2a30';
    x.fill();
    x.shadowBlur = 0;
    x.save();
    rrect(x, -kw / 2, -kh / 2, kw, kh, 10);
    x.clip();
    const im = imgs.get(kk.id);
    if (im) {
      const s = Math.max(kw / im.width, kh / im.height);
      x.drawImage(im, -(im.width * s) / 2, -(im.height * s) / 2, im.width * s, im.height * s);
    } else {
      x.fillStyle = '#fff';
      x.font = `700 15px 'Noto Sans JP', sans-serif`;
      x.textBaseline = 'top';
      wrapText(x, kk.name, -kw / 2 + 10, -kh / 2 + 12, kw - 20, 20, 6);
    }
    x.restore();
    x.lineWidth = 4;
    x.strokeStyle = GOLD;
    rrect(x, -kw / 2, -kh / 2, kw, kh, 10);
    x.stroke();
    /* 「KEY」タグ */
    x.fillStyle = GOLD;
    poly([
      [-kw / 2 - 10, kh / 2 - 22],
      [-kw / 2 + 62, kh / 2 - 22],
      [-kw / 2 + 54, kh / 2 + 6],
      [-kw / 2 - 18, kh / 2 + 6],
    ]);
    x.fill();
    x.fillStyle = '#111';
    x.font = `800 italic 16px ${F}`;
    x.textBaseline = 'middle';
    x.fillText('★ KEY', -kw / 2 - 6, kh / 2 - 7);
    x.restore();
  }

  /* ── 色ごとの枚数（内訳バーのかわりに、同じ場所へ） ── */
  tally.forEach(([v, col, nm], i) => {
    const w = (bw - 8 * (tally.length - 1)) / tally.length,
      tx = pad + i * (w + 8),
      ty = by - 6;
    x.save();
    x.globalAlpha = v ? 1 : 0.4;
    rrect(x, tx, ty, w, 40, 8);
    x.fillStyle = 'rgba(255,255,255,.1)';
    x.fill();
    x.fillStyle = col;
    x.beginPath();
    x.arc(tx + 20, ty + 20, 10, 0, 7);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,.7)';
    x.lineWidth = 1.5;
    x.stroke();
    x.textBaseline = 'middle';
    x.textAlign = 'left';
    x.fillStyle = '#fff';
    x.font = `700 17px ${F}`;
    x.fillText(nm, tx + 36, ty + 21);
    x.textAlign = 'right';
    x.font = `800 23px ${F}`;
    x.fillText(String(v), tx + w - 14, ty + 21);
    x.restore();
  });
  /* ── 別に出すカード（チャンネル） ── */
  sides.slice(0, 1).forEach(c => {
    const sy0 = head - sideH + 4,
      sh = sideH - 26,
      ch1 = sh - 28,
      im = imgs.get(c.id),
      cw1 = im ? Math.min((ch1 * im.width) / im.height, 420) : (ch1 * 88) / 63, /* 絵のもとの向きのまま（チャンネルは横長） */
      cx = pad + 16,
      cy = sy0 + 14,
      tx = cx + cw1 + 28,
      tw = W - pad - 24 - tx,
      col = V.sideCol(c);
    rrect(x, pad, sy0, W - pad * 2, sh, 14);
    x.fillStyle = 'rgba(255,255,255,.08)';
    x.fill();
    x.lineWidth = 2.5;
    x.strokeStyle = col;
    x.stroke();
    x.save();
    shadow('rgba(0,0,0,.6)', 16, 6);
    rrect(x, cx, cy, cw1, ch1, 9);
    x.fillStyle = '#1c1c21';
    x.fill();
    x.restore();
    x.save();
    rrect(x, cx, cy, cw1, ch1, 9);
    x.clip();
    if (im) {
      const s = Math.max(cw1 / im.width, ch1 / im.height);
      x.drawImage(im, cx + (cw1 - im.width * s) / 2, cy + (ch1 - im.height * s) / 2, im.width * s, im.height * s);
    } else {
      x.fillStyle = col;
      x.fillRect(cx, cy, cw1, ch1);
    }
    x.restore();
    if (own) ownTag(c, cx + cw1 - 6, cy + 6, 30);
    x.textAlign = 'left';
    x.textBaseline = 'alphabetic';
    x.font = `800 17px ${F}`;
    const t = DV.side.n,
      w1 = x.measureText(t).width + 26;
    x.fillStyle = col;
    poly([
      [tx + 7, cy],
      [tx + w1 + 7, cy],
      [tx + w1, cy + 28],
      [tx, cy + 28],
    ]);
    x.fill();
    x.fillStyle = '#fff';
    x.fillText(t, tx + 15, cy + 20);
    x.fillStyle = '#d4d4dc';
    x.font = `700 17px ${F}`;
    x.fillText(V.side(c), tx + w1 + 20, cy + 20);
    let ns = 36;
    x.font = `800 ${ns}px ${F}`;
    while (ns > 22 && x.measureText(c.name).width > tw) x.font = `800 ${(ns -= 2)}px ${F}`;
    x.fillStyle = '#fff';
    wrapText(x, c.name, tx, cy + 74, tw, ns, 1);
    x.fillStyle = '#d4d4dc';
    x.font = `500 17px ${F}`;
    wrapText(x, String(c.text || '').replace(/\s*\n\s*/g, ' '), tx, cy + 108, tw, 25, 4);
  });

  /* ── カード ── */
  const seenKey = { v: false };
  uniq.forEach((c, j) => {
    const cx = pad + (j % cols) * (cw + gap),
      cy = head + Math.floor(j / cols) * (chh + gap),
      r = all ? 6 : 9;
    const isKey = kk && kk.id === c.id && !seenKey.v;
    if (isKey && all) seenKey.v = true;
    /* 影 */
    x.save();
    shadow('rgba(0,0,0,.7)', 18, 8);
    rrect(x, cx, cy, cw, chh, r);
    x.fillStyle = '#1c1c21';
    x.fill();
    x.restore();
    x.save();
    rrect(x, cx, cy, cw, chh, r);
    x.clip();
    const im = imgs.get(c.id);
    if (im) {
      const s = Math.max(cw / im.width, chh / im.height),
        dw = im.width * s,
        dh = im.height * s;
      x.drawImage(im, cx + (cw - dw) / 2, cy + (chh - dh) / 2, dw, dh);
    } else {
      g = x.createLinearGradient(cx, cy, cx, cy + chh);
      g.addColorStop(0, c.type === 'event' ? '#18181b' : '#2e2e36');
      g.addColorStop(1, c.type === 'event' ? '#050506' : '#1a1a1f');
      x.fillStyle = g;
      x.fillRect(cx, cy, cw, chh);
      x.fillStyle = '#fff';
      x.textBaseline = 'top';
      x.font = `700 ${all ? 13 : 17}px 'Noto Sans JP', sans-serif`;
      wrapText(x, c.name, cx + 8, cy + 10, cw - 16, all ? 17 : 22, 5);
      x.font = `700 ${all ? 11 : 14}px 'Noto Sans JP', sans-serif`;
      x.fillStyle = '#a1a1aa';
      x.fillText(
        V.sub(c),
        cx + 8,
        cy + chh - (all ? 30 : 34),
      );
    }
    /* 下に色の帯（2色のカードは半分ずつ） */
    V.cols(c, d).forEach((col, i, L) => {
      x.fillStyle = col;
      x.fillRect(cx + (cw / L.length) * i, cy + chh - (all ? 5 : 7), cw / L.length, all ? 5 : 7);
    });
    /* 上にうっすらツヤ */
    g = x.createLinearGradient(cx, cy, cx + cw * 0.6, cy + chh * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,.14)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(cx, cy, cw, chh);
    x.restore();
    /* 細い枠。キーカードは金 */
    x.lineWidth = isKey ? 3.5 : 1.5;
    x.strokeStyle = isKey ? GOLD : 'rgba(255,255,255,.22)';
    rrect(x, cx, cy, cw, chh, r);
    x.stroke();
    if (isKey) {
      const ts = all ? 18 : 22;
      x.fillStyle = GOLD;
      poly([
        [cx, cy + 10],
        [cx + ts * 1.6, cy + 10],
        [cx + ts * 1.6 - 6, cy + 10 + ts * 1.25],
        [cx, cy + 10 + ts * 1.25],
      ]);
      x.fill();
      x.fillStyle = '#111';
      x.font = `800 ${ts}px sans-serif`;
      x.textBaseline = 'middle';
      x.textAlign = 'left';
      x.fillText('★', cx + 5, cy + 10 + (ts * 1.25) / 2 + 1);
    }
    /* 持っている枚数（通常表示では、同じカードの1枚目だけ） */
    if (own && (!all || uniq[j - 1] !== c)) ownTag(c, cx + cw - 4, cy + 5, Math.min(32, Math.max(22, cw * 0.2)));
    /* 枚数タグ（右下・斜め。まとめて表示の時だけ） */
    if (all) return;
    const num = '×' + d.cards[c.id],
      th = Math.max(28, cw * 0.22),
      tw2 = Math.max(52, cw * 0.46),
      tx = cx + cw - tw2 + 8,
      ty = cy + chh - th - 14;
    x.save();
    shadow('rgba(0,0,0,.6)', 10, 3);
    x.fillStyle = RED;
    poly([
      [tx + th * 0.35, ty],
      [tx + tw2, ty],
      [tx + tw2 - th * 0.35, ty + th],
      [tx, ty + th],
    ]);
    x.fill();
    x.restore();
    x.fillStyle = '#fff';
    poly([
      [tx + th * 0.35 - 7, ty],
      [tx + th * 0.35 - 2, ty],
      [tx - 2, ty + th],
      [tx - 7, ty + th],
    ]);
    x.fill();
    x.font = `800 italic ${Math.round(th * 0.78)}px ${F}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(num, tx + tw2 / 2, ty + th / 2 + 1);
    x.textAlign = 'left';
  });

  /* ── 下：日付 ── */
  const fy = H - foot / 2 + 4;
  x.textBaseline = 'middle';
  const dt = new Date(),
    ds = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')}`;
  x.font = `700 italic 16px ${F}`;
  x.fillStyle = '#71717a';
  x.textAlign = 'right';
  x.fillText(ds, W - pad, fy);
  x.textAlign = 'left';
  if (own) {
    const L = [...sides, ...list],
      need = L.reduce((a, c) => a + d.cards[c.id], 0),
      have = L.reduce((a, c) => a + Math.min(Own.num(c.id), d.cards[c.id]), 0);
    x.font = `700 20px ${F}`;
    x.fillStyle = '#e4e4e7';
    x.fillText(`持っているカード ${have} / ${need}枚${have < need ? `（あと${need - have}枚）` : ''}`, pad, fy);
  }
  x.textBaseline = 'top';
  g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, `rgba(${V.rgb},0)`);
  g.addColorStop(0.5, RED);
  g.addColorStop(1, `rgba(${V.rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, H - 4, W, 4);
  return cv;
}

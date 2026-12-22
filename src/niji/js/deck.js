/* にじるーむ — deck.js：デッキ画面（一覧・編集・絞り込み・デッキ画像の保存）
 * ばぼるーむの shared/05-deck.js を、にじなな（チャンネル1枚＋50枚・同じ番号は4枚まで・クラスと限定）に合わせたもの
 * 一覧・保存など、ばぼるーむと同じ部分は shared/05b-deck-common.js。カードの絞り込みと並べ替えは filter.js（カードタブと共通） */
/* ========== デッキ画面 ========== */
let curDeck = DECKS[0]?.id || null;
/* 編集中のデッキは「下書き」（コピー）。「デッキを保存」を押すまで DECKS には書き込まない */
let draft = null,
  draftDirty = false;
window.addEventListener('beforeunload', e => {
  if (deckMode === 'edit' && draftDirty) e.preventDefault();
});
const DECK_N = 50, SAME_N = 4;
const chanOf = d => Object.keys(d.cards).map(card).find(c => c && c.k === 'C') || null;
/* そのデッキのチャンネルで使えるカードか（同じクラス・限定） */
const fits = (c, ch) => !ch || c.k === 'C' || (c.c === ch.c && limOk(c, ch));
/* n は 50枚のデッキの枚数。チャンネルカード1枚は別に数える */
function deckCheck(d) {
  let n = 0, miss = 0; const kn = { L: 0, E: 0, S: 0 }, errs = [], chs = [];
  for (const [id, k] of Object.entries(d.cards)) {
    const c = card(id); if (!c) { miss += k; continue; } if (c.k === 'C') { for (let i = 0; i < k; i++) chs.push(c); continue; }
    n += k; kn[c.k] += k; if (k > (c.io ? 1 : SAME_N)) errs.push(`《${c.name}》${c.no}は${c.io ? '1枚まで（IRIS ONE）' : SAME_N + '枚まで'}（現在${k}枚）`);
  }
  const ch = chs[0] || null;
  if (chs.length !== 1) errs.unshift(chs.length ? `チャンネルカードは1枚だけ（現在${chs.length}枚）` : 'チャンネルカードを1枚選んでください');
  if (n !== DECK_N) errs.push(`${DECK_N}枚ちょうどが必要（現在${n}枚）`);
  if (ch) { const L = Object.keys(d.cards).map(card).filter(c => c && !fits(c, ch)); if (L.length) errs.push(`このチャンネルでは使えないカード：${L.slice(0, 4).map(c => `《${c.name}》${c.no}（${c.c !== ch.c ? 'クラス' : '限定'}）`).join('、')}${L.length > 4 ? ' ほか' : ''}`); }
  if (miss) errs.push(`未登録カード${miss}枚`);
  return { n, ch, kn, c: kn.L, e: kn.E + kn.S, errs };
}
/* 1枚ふやせるか（同じ番号は4枚まで・IRIS ONE は1枚まで）。チャンネルを選ぶと、前のチャンネルと入れかわる */
function canAdd(d, id) {
  const c = card(id); if (!c) return false;
  if (c.k === 'C') { if (d.cards[id]) return false; for (const k of Object.keys(d.cards)) if (card(k)?.k === 'C') delete d.cards[k]; return true; }
  const m = c.io ? 1 : SAME_N, ch = chanOf(d); if ((d.cards[id] || 0) >= m) { toast(c.io ? 'IRIS ONE のカードは1枚までです' : `同じ番号のカードは${m}枚までです`); return false; }
  if (!fits(c, ch)) { toast(c.c !== ch.c ? `チャンネル（${CLSN[ch.c]}）とクラスがちがいます` : '限定の条件が、チャンネルと合いません'); return false; } return true;
}
let deckTab = 'pool',
  poolMax = 60;
const deckF = makeFilter('deck', () => { poolMax = 60; renderDecksKeep(); });
function poolRow(c, d) {
  const n = d.cards[c.id] || 0,
    kk = keyCard(d),
    isK = kk && kk.id === c.id;
  return `<div class="pr${n ? ' in' : ''}">${deckTab === 'deck' ? `<button class="kbtn${isK ? ' on' : ''}" data-key="${esc(c.id)}" aria-label="キーカードにする" title="キーカードにする">${isK ? '★' : '☆'}</button>` : ''}<div class="prl pi" data-ci="${esc(c.id)}">${IMG[c.id] ? `<span class="pth big" style="${imgCss(c.id)}"></span>` : ''}<div><div class="nm">${esc(c.name)}</div><div class="mute fs13">${esc(subLine(c))}</div>${c.text ? `<div class="mute fs13">${esc(c.text.replace(/\n/g, '／'))}</div>` : ''}</div></div>
<div class="cnt"><button data-dm="${esc(c.id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(c.id)}" aria-label="増やす">＋</button></div></div>`;
}
let deckMode = 'list';
/* レベルごとの枚数 */
function curveHTML(d) {
  const v = Array(10).fill(0);
  for (const [id, n] of Object.entries(d.cards)) { const c = card(id); if (c && c.k !== 'C') v[Math.min(9, Math.max(0, c.cost))] += n; }
  const m = Math.max(1, ...v);
  return `<div class="curve" role="img" aria-label="レベルごとの枚数：${v.map((n, i) => `レベル${i}が${n}枚`).join('、')}">${v.map((n, i) => `<div><b>${n || ''}</b><i style="height:${(n / m) * 38}px"></i><span>${i}</span></div>`).join('')}</div>`;
}
/* カードの枠の色（クラス） */
const rcVar = c => `--rc:var(--c${c.c})`;
let deckView = store.get('vbsim.deckView', 'grid'),
  deckCardSort = store.get('vbsim.deckCardSort', 'cost'),
  deckListSort = store.get('vbsim.deckSort2', 'manual');
function deckCards(d) {
  const cs = Object.keys(d.cards)
      .map(id => card(id))
      .filter(Boolean);
  if (deckCardSort === 'name') return sortCards(cs, 'name');
  if (deckCardSort === 'count') return cs.sort((a, b) => d.cards[b.id] - d.cards[a.id] || byNo(a, b));
  if (deckCardSort === 'cost') return cs.sort(cardOrd);
  if (deckCardSort === 'color') return cs.sort((a, b) => b.cl.length - a.cl.length || a.cost - b.cost || byNo(a, b));
  if (deckCardSort === 'pow') return sortCards(cs, 'pow');
  if (deckCardSort === 'no')
    return cs.sort((a, b) => byKind(a, b) || byNo(a, b));
  return cs.sort(cardOrd);
}
function deckTabHTML(d, k) {
  $('#dctl').innerHTML =
    `<div class="rchips">${k.ch ? `<span class="rchip hc-${k.ch.c}">${CLSN[k.ch.c]}・${esc(k.ch.name)}</span>` : '<span class="rchip out bad">チャンネルなし</span>'}${Object.entries(k.kn).map(([t, n]) => `<span class="rchip out">${KINDN[t]} ${n}</span>`).join('')}<span class="rchip out${k.n !== DECK_N ? ' bad' : ''}">デッキ ${k.n}/${DECK_N}</span></div>${curveHTML(d)}
<div class="dtool"><span class="seg2"><button data-dv="grid" class="${deckView === 'grid' ? 'on' : ''}">画像</button><button data-dv="list" class="${deckView === 'list' ? 'on' : ''}">リスト</button></span><select id="dcs" aria-label="カードの並び順"><option value="cost">レベル順</option><option value="no">番号順</option><option value="name">名前順</option><option value="pow">パワーが高い順</option><option value="color">色が多い順</option><option value="count">枚数が多い順</option></select></div>`;
  if (deckCardSort === 'role') deckCardSort = 'cost';
  $('#dcs').value = deckCardSort;
  const cs = deckCards(d),
    kk = keyCard(d),
    miss = Object.keys(d.cards).filter(id => !card(id));
  const missHTML = miss.length ? `<p class="bad">未登録のカード：${esc(miss.join('、'))}</p>` : '';
  if (!cs.length)
    return (
      '<p class="mute">まだカードがありません。「カードを探す」から＋で追加してください。</p>' + missHTML
    );
  if (deckView === 'list') return cs.map(c => poolRow(c, d)).join('') + missHTML;
  let first = new Set();
  return (
    `<div class="tgrid">${cs
      .flatMap(c => Array(d.cards[c.id]).fill(c))
      .map(c => {
        const star = kk && kk.id === c.id && !first.has(c.id);
        first.add(c.id);
        return `<button class="tile${c.type === 'event' ? ' ev' : ''}" data-tile="${esc(c.id)}" style="${IMG[c.id] ? imgCss(c.id) + ';' : ''}${rcVar(c)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : esc(c.name)}${star ? '<span class="tk">★</span>' : ''}</button>`;
      })
      .join('')}</div>` + missHTML
  );
}
/* カード1種類の設定（枚数・キーカード） */
function tileDlg(id) {
  const d = edDeck(),
    c = card(id);
  if (!d || !c) return;
  const n = d.cards[id] || 0,
    kk = keyCard(d);
  openDlg(`${cardInfo(c)}
<div class="row"><span class="mute">枚数</span><div class="cnt"><button type="button" data-tn="-1" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button type="button" data-tn="1" aria-label="増やす">＋</button></div><button type="button" data-tk="1">${kk && kk.id === id ? '★ キーカード' : '☆ キーカードにする'}</button></div>
<button value="x" class="pri">閉じる</button>`);
  dlgf.onclick = e => {
    const b = e.target.closest('[data-tn],[data-tk]');
    if (!b) return;
    if (b.dataset.tn) {
      if (+b.dataset.tn > 0 && !canAdd(d, id)) return;
      d.cards[id] = (d.cards[id] || 0) + +b.dataset.tn;
      if (d.cards[id] <= 0) delete d.cards[id];
    }
    if (b.dataset.tk) {
      if (d.key === id) delete d.key;
      else d.key = id;
    }
    markDirty();
    if (d.cards[id]) tileDlg(id);
    else dlg.close();
  };
}
const madeAt = d => d.made || (/^d\d{13}$/.test(d.id) ? +d.id.slice(1) : 0);
function keyCard(d) {
  if (d.key && d.cards[d.key] && card(d.key)) return card(d.key);
  let best = null,
    bn = -1;
  for (const [id, n] of Object.entries(d.cards)) {
    const c = card(id);
    if (!c) continue;
    const sc = c.k === 'C' ? 999 : n * 10 + (c.type === 'char' ? c.cost : 0);
    if (sc > bn) {
      bn = sc;
      best = c;
    }
  }
  return best;
}
function renderDecks() {
  $('#dlv').hidden = deckMode !== 'list';
  $('#dev').hidden = deckMode !== 'edit';
  $('#dnew').hidden = deckMode !== 'list';
  if (deckMode === 'list') return renderDeckList();
  const d = draft;
  if (!d) {
    deckMode = 'list';
    return renderDecks();
  }
  if (document.activeElement !== $('#dname')) $('#dname').value = d.name;
  saveBtn();
  const k = deckCheck(d);
  $('#dstat').innerHTML =
    `<div class="dbar${k.n === DECK_N ? ' full' : ''}"><i style="width:${Math.min(100, (k.n / DECK_N) * 100)}%"></i></div><div class="dst"><span class="${k.n === DECK_N ? 'ok' : k.n > DECK_N ? 'bad' : ''}">${k.n} / ${DECK_N}枚</span><span>${k.ch ? esc(CLSN[k.ch.c]) : 'チャンネル未選択'}</span><span>ライバー ${k.kn.L}</span><span>イベント ${k.kn.E}</span><span>ステージ ${k.kn.S}</span></div>${k.errs.length ? `<div class="bad fs13">${esc(k.errs.join('、'))}</div>` : ''}`;
  $('#dtp').classList.toggle('on', deckTab === 'pool');
  $('#dtd').classList.toggle('on', deckTab === 'deck');
  $('#dtd').textContent = `デッキの中身 ${k.n}`;
  $('#dfw').hidden = deckTab !== 'pool';
  $('#dpv').hidden = deckTab !== 'pool';
  $('#dpv').querySelectorAll('[data-pv]').forEach(b => b.classList.toggle('on', b.dataset.pv === poolView));
  $('#dcols').hidden = deckTab !== 'pool' || poolView !== 'grid';
  $('#dcols').innerHTML = colSelHTML(poolCols);
  if (deckTab === 'deck') {
    $('#dres').textContent = '';
    $('#pool').classList.remove('cgrid');
    $('#pool').innerHTML = deckTabHTML(d, k);
    return;
  }
  $('#dctl').innerHTML = '';
  deckF.draw($('#dfw'));
  const list = deckF.apply(DB.filter(c => fits(c, k.ch))); // チャンネルを選んだら、そのデッキで使えるカードだけを出す
  $('#dres').textContent = k.ch ? `このチャンネルで使えるカード ${list.length}件` : `${list.length}件（先にチャンネルを選ぶと、使えるカードだけになります）`;
  const grid = poolView === 'grid';
  $('#pool').classList.toggle('cgrid', grid);
  setCols($('#pool'), poolCols);
  $('#pool').innerHTML =
    list
      .slice(0, poolMax)
      .map(c => (grid ? poolTile(c, d) : poolRow(c, d)))
      .join('') +
      (list.length > poolMax
        ? `<button class="w100 span-all" id="pmore">もっと見る（残り${list.length - poolMax}件）</button>`
        : '') || '<p class="mute">条件に合うカードがありません。</p>';
}
/* 「カードを探す」の画像表示：カード画像を列で並べ、下に −・枚数・＋（画像をタップで詳細） */
let poolView = store.get('vbsim.poolView', 'grid'),
  poolCols = store.get('vbsim.poolCols', 4);
function poolTile(c, d) {
  const n = d.cards[c.id] || 0;
  return `<div class="ct${n ? ' in' : ''}"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-ci="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(stStr(c))}</span>`}${n ? `<span class="ctn">${n}</span>` : ''}</button><div class="cnt sm"><button data-dm="${esc(c.id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(c.id)}" aria-label="増やす">＋</button></div></div>`;
}
$('#dctl').addEventListener('click', e => {
  const v = e.target.closest('[data-dv]');
  if (v) {
    deckView = v.dataset.dv;
    store.set('vbsim.deckView', deckView);
    renderDecks();
  }
});
$('#dctl').addEventListener('change', e => {
  if (e.target.id === 'dcs') {
    deckCardSort = e.target.value;
    store.set('vbsim.deckCardSort', deckCardSort);
    renderDecks();
  }
});
$('#dpv').addEventListener('click', e => {
  const b = e.target.closest('[data-pv]');
  if (!b) return;
  poolView = b.dataset.pv;
  store.set('vbsim.poolView', poolView);
  renderDecksKeep();
});
$('#dcols').addEventListener('click', e => {
  const b = e.target.closest('[data-cols]');
  if (!b) return;
  poolCols = +b.dataset.cols;
  store.set('vbsim.poolCols', poolCols);
  renderDecksKeep();
});
$('#dsort').addEventListener('change', () => {
  deckListSort = $('#dsort').value;
  store.set('vbsim.deckSort2', deckListSort);
  renderDecks();
});
$('#dtp').addEventListener('click', () => {
  deckTab = 'pool';
  renderDecks();
});
$('#dtd').addEventListener('click', () => {
  deckTab = 'deck';
  renderDecks();
});
$('#pool').addEventListener('click', e => {
  if (e.target.id === 'pmore') {
    poolMax += 60;
    renderDecks();
    return;
  }
  const tl = e.target.closest('[data-tile]');
  if (tl) return tileDlg(tl.dataset.tile);
  const ci = e.target.closest('[data-ci]');
  if (ci) {
    if (deckTab === 'deck') return tileDlg(ci.dataset.ci);
    const c = card(ci.dataset.ci);
    if (c) cardDlg(c);
  }
});
$('#dlist').addEventListener('click', e => {
  const b = e.target.closest('[data-deck]');
  const dk = b && DECKS.find(x => x.id === b.dataset.deck);
  if (dk) {
    openDeck(dk);
    deckTab = 'deck';
    renderDecks();
    window.scrollTo(0, 0);
  }
});
$('#dback').addEventListener('click', () =>
  guardLeave(() => {
    deckMode = 'list';
    draft = null;
    renderDecks();
    window.scrollTo(0, 0);
  }),
);
$('#dsave').addEventListener('click', saveDraft);
$('#pool').addEventListener('click', e => {
  const d = edDeck();
  if (!d) return;
  const p = e.target.closest('[data-dp]'),
    m = e.target.closest('[data-dm]');
  const ky = e.target.closest('[data-key]');
  if (ky) {
    d.key = d.key === ky.dataset.key ? undefined : ky.dataset.key;
    if (!d.key) delete d.key;
    markDirty();
    return;
  }
  if (p && !canAdd(d, p.dataset.dp)) return;
  if (p) d.cards[p.dataset.dp] = (d.cards[p.dataset.dp] || 0) + 1;
  if (m) {
    const id = m.dataset.dm;
    d.cards[id] = (d.cards[id] || 0) - 1;
    if (d.cards[id] <= 0) delete d.cards[id];
  }
  if (p || m) markDirty();
});
$('#dname').addEventListener('input', () => {
  const d = edDeck();
  if (d) {
    d.name = $('#dname').value.slice(0, 60) || '無題';
    draftDirty = true;
    saveBtn();
  }
});
$('#dnew').addEventListener('click', () => {
  const d = { id: 'd' + Date.now(), name: '新しいデッキ', cards: {}, updated: Date.now() };
  openDeck(d, true);
  deckTab = 'pool';
  renderDecks();
  window.scrollTo(0, 0);
});
/* ---------- デッキを画像にして端末に保存 ---------- */
/* デッキ画像。all=false（まとめて表示）：同じカードは1枚にまとめて「×枚数」を付ける。
   all=true（通常表示）：50枚をすべて並べる。
   見た目：黒地にスピード線と赤い斜めの帯。上にデッキ名・枚数・色の内訳バー・キーカード */
async function deckImage(d, noImg, all = false) {
  const list = deckCards(d);
  const uniq = all ? list.flatMap(c => Array(d.cards[c.id]).fill(c)) : list;
  const k = deckCheck(d),
    kk = keyCard(d);
  const n = uniq.length;
  const W = 1200,
    pad = 40,
    gap = all ? 10 : 16,
    cols = all ? 10 : Math.min(10, Math.max(5, Math.ceil(n / 2)));
  const cw = (W - pad * 2 - gap * (cols - 1)) / cols,
    chh = (cw * 88) / 63;
  const rows = Math.max(1, Math.ceil(n / cols)),
    head = 268,
    foot = 70;
  const H = Math.round(head + rows * chh + (rows - 1) * gap + foot);
  const RED = '#2aa9e0', /* 帯の色（にじるーむの空色） */
    GOLD = '#ffe58a',
    F = "'Zen Kaku Gothic New', 'Hiragino Sans', sans-serif";
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d');
  const colOf = { S: '#c22a7a', L: '#3554b8', C: '#0f93b5', T: '#d9780a' };
  const imgs = new Map();
  if (!noImg)
    await Promise.all(
      list.map(async c => imgs.set(c.id, IMG[c.id] ? await loadImgEl(IMG[c.id]) : null)),
    );
  const poly = pts => {
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
  };

  /* ── 背景：ほぼ黒 → 右上に赤い光、左下にうっすら白い光 ── */
  x.fillStyle = '#0f1938';
  x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W * 0.88, -40, 0, W * 0.88, -40, 760);
  g.addColorStop(0, 'rgba(42,169,224,.42)');
  g.addColorStop(1, 'rgba(42,169,224,0)');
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
  for (let gy = 8; gy < head; gy += 16)
    for (let gx = W - 520; gx < W; gx += 16) {
      const r = 3.6 * ((gx - (W - 520)) / 520) * (1 - gy / head);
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
      [x0 + w - head * sl, head],
      [x0 - head * sl, head],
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
  g.addColorStop(1, '#b9a2ff');
  x.fillStyle = g;
  x.fillRect(0, 0, W, 6);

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
  x.shadowColor = 'rgba(42,169,224,.55)';
  x.shadowBlur = 24;
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  wrapText(x, d.name, 0, 0, nameW, fs, 1);
  x.restore();
  /* 数字：CARDS / CHARA / EVENT */
  const stats = [
    [k.n, 'CARDS'],
    [k.kn.L, 'LIVER'],
    [k.kn.E, 'EVENT'],
    [k.kn.S, 'STAGE'],
  ];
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
  /* 色の内訳バー */
  const cn = {}; for (const [id, n] of Object.entries(d.cards)) for (const c of card(id)?.cl || '') cn[c] = (cn[c] || 0) + n;
  const segs = [...COLS7].filter(c => cn[c]).map(c => [c, cn[c], COLH[c], COLN[c]]);
  const tot = segs.reduce((a, s) => a + s[1], 0) || 1;
  const bx = pad,
    by = 220,
    bw = W - pad * 2 - 210,
    bh = 26;
  x.save();
  rrect(x, bx, by, bw, bh, 6);
  x.clip();
  x.fillStyle = 'rgba(255,255,255,.08)';
  x.fillRect(bx, by, bw, bh);
  let px = bx;
  x.font = `700 14px 'Noto Sans JP', sans-serif`;
  x.textBaseline = 'middle';
  for (const [r, v, col, nm] of segs) {
    const w = (bw * v) / tot;
    x.fillStyle = col;
    x.fillRect(px, by, w + 1, bh);
    x.fillStyle = '#fff';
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
    x.shadowColor = 'rgba(255,196,0,.6)';
    x.shadowBlur = 30;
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
    x.shadowColor = 'rgba(0,0,0,.7)';
    x.shadowBlur = 18;
    x.shadowOffsetY = 8;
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
        stStr(c),
        cx + 8,
        cy + chh - (all ? 30 : 34),
      );
    }
    /* 下にカードの色の帯 */
    x.fillStyle = colOf[c.c];
    x.fillRect(cx, cy + chh - (all ? 5 : 7), cw, all ? 5 : 7);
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
    /* 枚数タグ（右下・斜め。まとめて表示の時だけ） */
    if (all) return;
    const num = '×' + d.cards[c.id],
      th = Math.max(28, cw * 0.22),
      tw2 = Math.max(52, cw * 0.46),
      tx = cx + cw - tw2 + 8,
      ty = cy + chh - th - 14;
    x.save();
    x.shadowColor = 'rgba(0,0,0,.6)';
    x.shadowBlur = 10;
    x.shadowOffsetY = 3;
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
  x.textBaseline = 'top';
  g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(42,169,224,0)');
  g.addColorStop(0.5, RED);
  g.addColorStop(1, 'rgba(42,169,224,0)');
  x.fillStyle = g;
  x.fillRect(0, H - 4, W, 4);
  return cv;
}
let deckImgAll = store.get('vbsim.deckImgAll', false);
$('#dimg').addEventListener('click', () => showDeckImage());
/* デッキ画像の表示と保存。「まとめて表示」「通常表示」を切り替えられる（選んだ方を覚えておく） */
async function showDeckImage() {
  const d = edDeck();
  if (!d) return;
  toast('画像を作っています…');
  const { cv, url } = await deckImageURL(d, deckImgAll);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const fname =
    (String(d.name)
      .replace(/[\\/:*?"<>|#&'%]/g, '')
      .trim() || 'deck') +
    (deckImgAll ? '' : '_まとめ') +
    '.png';
  openDlg(
    `<h3>デッキ画像</h3><div class="seg dimgmode"><label><input type="radio" name="dimgm" value="0"${deckImgAll ? '' : ' checked'}>まとめて表示</label><label><input type="radio" name="dimgm" value="1"${deckImgAll ? ' checked' : ''}>通常表示（${DECK_N}枚）</label></div><img src="${url}" alt="${esc(d.name)}" style="width:100%;border-radius:8px"><p class="mute m0">うまく保存できない時は、画像を長押しして「写真に追加」（「画像を保存」）を選んでください</p><div class="row"><button type="button" id="dimgsave" class="hot">写真に保存</button><button value="x">閉じる</button></div>`,
  );
  for (const r of document.querySelectorAll('input[name=dimgm]'))
    r.onchange = () => {
      deckImgAll = r.value === '1';
      store.set('vbsim.deckImgAll', deckImgAll);
      showDeckImage();
    };
  $('#dimgsave').onclick = async () => {
    if (!blob) return toast('画像を作れませんでした');
    /* スマホでは共有シートを開き、「画像を保存」で写真アプリに直接保存する（ファイルにはしない） */
    if (await saveImageToPhotos(blob, fname)) return;
    try {
      saveFile(fname, blob);
      toast('保存しました');
    } catch (e) {
      toast('保存できませんでした。画像を長押しして保存してください');
    }
  };
}
/* 複製・取り込みは、新しいデッキの下書きとして開く（保存を押すまで一覧には入らない） */
$('#dcopy').addEventListener('click', () =>
  guardLeave(() => {
    const s = DECKS.find(x => x.id === curDeck) || draft;
    if (!s) return;
    const d = {
      id: 'd' + Date.now(),
      name: (s.name + ' のコピー').slice(0, 60),
      cards: { ...s.cards },
      key: s.key,
      roles: { ...(s.roles || {}) },
      updated: Date.now(),
    };
    openDeck(d, true);
    renderDecks();
    toast('複製しました（まだ保存していません）');
  }),
);
$('#ddel').addEventListener('click', () => {
  if (!draft) return;
  const s = DECKS.find(x => x.id === draft.id);
  confirmDlg(`「${draft.name}」を削除しますか？`, () => {
    if (s) {
      DECKS = DECKS.filter(x => x !== s);
      deckGone.add(s.id);
      markDead(s.id);
      saveDecks();
    }
    curDeck = DECKS[0]?.id;
    draft = null;
    draftDirty = false;
    deckMode = 'list';
    renderDecks();
  });
});

/* バボカ!!BREAK 対戦シミュレーター — 05b-deck-common.js
 * デッキ画面の本体（バボカ・ホロビート・にじななで共用）
 * ゲームごとの決まりと言葉は、バボカは 05-deck.js、ほかは card/d-deck.js と各ゲームの deck.js：
 *   DECK_N・deckCheck・canAdd・madeAt・DIMG（デッキ画像の色）・deckCardSort（いまの並べ方）
 *   DV … keyPt（キーカードの選ばれやすさ）・stat・chips（枚数の内訳）・curve（枚数のグラフ）・sorts（カードの並べ方 { 名前: [言葉, 並べる関数] }）・pool（探す画面のカード [一覧, 件数の文]）
 *        side（デッキの枚数とは別に、上に分けて出すカード { n 呼び名, is(カード) }。にじななのチャンネル。なければ書かない）
 *        row（リスト1行の中身）・st（画像がない時の文）・tile（画像表示の枠の色と足すもの）・init（描く前に）・dlg / act（カード1種類の画面に足すもの・そのボタン）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ---------- 編集中のデッキ ---------- */
let curDeck = DECKS[0]?.id || null;
/* 編集中のデッキは「下書き」（コピー）。「デッキを保存」を押すまで DECKS には書き込まない */
let draft = null,
  draftDirty = false;
let deckMode = 'list',
  deckTab = 'pool',
  poolMax = 60,
  poolSide = null; /* 「カードを探す」で DV.side のカードを出すか。null … まだ選んでいなければ出す */
let deckView = store.get('vbsim.deckView', 'grid'),
  deckListSort = store.get('vbsim.deckSort2', 'manual');
const edDeck = () => (deckMode === 'edit' ? draft : null);
function openDeck(d, dirty = false) {
  draft = structuredClone(d);
  curDeck = d.id;
  draftDirty = dirty;
  deckMode = 'edit';
  poolSide = null;
}
/* 「デッキを保存」ボタン：変更があれば押せる、なければ「保存済み」 */
function saveBtn() {
  $('#dsave').disabled = !draftDirty;
  $('#dsave').textContent = draftDirty ? 'デッキを保存' : '保存済み ✓';
}
/* 下書きを変えたしるし */
function markDirty() {
  draftDirty = true;
  renderDecksKeep();
}
function saveDraft() {
  if (!draft) return;
  draft.name = draft.name.trim() || '無題'; /* 名前を入れずに保存した時 */
  draft.updated = Date.now();
  const i = DECKS.findIndex(x => x.id === draft.id),
    c = structuredClone(draft);
  if (i < 0) DECKS.push(c);
  else DECKS[i] = c;
  saveDecks();
  draftDirty = false;
  renderDecksKeep();
  toast('デッキを保存しました');
}
/* 保存していない変更があるときは、離れる前に聞く */
function guardLeave(go) {
  if (deckMode !== 'edit' || !draftDirty) return go();
  openDlg(
    `<p>保存していない変更があります。</p><div class="row"><button value="save" class="pri">保存する</button><button value="drop">保存しない</button><button value="x">キャンセル</button></div>`,
    v => {
      if (v === 'save') saveDraft();
      if (v === 'save' || v === 'drop') {
        draftDirty = false;
        go();
      }
    },
  );
}
/* スクロール位置を保ったままデッキ画面を描き直す */
function renderDecksKeep() {
  const y = window.scrollY;
  renderDecks();
  window.scrollTo(0, y);
}
function sortedDecks() {
  const L = DECKS.slice();
  if (deckListSort === 'name') return L.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  if (deckListSort === 'made') return L.sort((a, b) => madeAt(a) - madeAt(b));
  if (deckListSort === 'manual') {
    ensureOrder();
    return L.sort((a, b) => (a.order ?? 1e15) - (b.order ?? 1e15) || madeAt(a) - madeAt(b));
  }
  return L.sort((a, b) => (b.updated || 0) - (a.updated || 0));
}
const mmdd = t => {
  if (!t) return '';
  const x = new Date(t);
  return String(x.getMonth() + 1).padStart(2, '0') + '/' + String(x.getDate()).padStart(2, '0');
};
function renderDeckList() {
  const L = sortedDecks();
  $('#dsort').value = deckListSort;
  $('#dcnt').textContent = DECKS.length ? DECKS.length + '個' : '';
  $('#dlist').innerHTML =
    L.map(x => {
      const k = deckCheck(x),
        kc = keyCard(x);
      const on = Many.on && Many.has(x.id);
      return `<div class="dkw${on ? ' picked' : ''}" data-row="${esc(x.id)}">${Many.on ? `<span class="dmc" data-pick="${esc(x.id)}" aria-hidden="true">${on ? '✓' : ''}</span>` : `<span class="dh" data-dh="${esc(x.id)}" aria-label="ドラッグで並べ替え" title="ドラッグで並べ替え">≡</span>`}<button class="dk" data-deck="${esc(x.id)}"${Many.on ? ` aria-pressed="${on}"` : ''}><span class="kc" style="${kc ? imgCss(kc.id) : ''}">${kc && !IMG[kc.id] ? esc(kc.name) : kc ? '' : 'カードなし'}</span><span class="dn">${esc(x.name)}${kc ? `<span class="kn">★ ${esc(kc.name)}</span>` : ''}</span><span class="dm"><span class="${k.errs.length ? 'bad' : 'ok'}">${k.n}/${DECK_N}${k.errs.length ? '' : ' ✓'}</span>${x.updated ? '<br>' + mmdd(x.updated) : ''}</span></button></div>`;
    }).join('') || '<p class="mute">デッキがありません。右下の「＋」で作れます。</p>';
  Many.draw();
}
/* 「自分で並べる」の並びがまだないデッキに、更新順で番号をつける */
function ensureOrder() {
  if (!DECKS.some(d => d.order == null)) return;
  const prev = DECKS.slice().sort(
    (a, b) => (a.order ?? 1e15) - (b.order ?? 1e15) || (b.updated || 0) - (a.updated || 0),
  );
  prev.forEach((d, i) => (d.order = i));
  saveDecks();
}
/* 1行に並べる枚数（5・4・3・2・1）を選ぶボタン（右下） */
function colSelHTML(cur) {
  return [5, 4, 3, 2, 1].map(n => `<button type="button" data-cols="${n}" class="${n === cur ? 'on' : ''}" aria-label="${n}列">${n}</button>`).join('');
}
function loadImgEl(src) {
  return new Promise(r => {
    if (!src) return r(null);
    const im = new Image();
    im.onload = () => r(im);
    im.onerror = () => r(null);
    im.src = src;
  });
}
function wrapText(x, t, px, py, w, lh, maxL) {
  let line = '',
    n = 0;
  for (const ch of String(t)) {
    if (x.measureText(line + ch).width > w && line) {
      x.fillText(n === maxL - 1 ? line.slice(0, -1) + '…' : line, px, py + n * lh);
      line = ch;
      n++;
      if (n >= maxL) return;
    } else line += ch;
  }
  if (line && n < maxL) x.fillText(line, px, py + n * lh);
}
function rrect(x, px, py, w, h, r) {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}
/* デッキ画像を作る（写真が多く細かい絵なので、軽い JPEG で）。カード画像のせいで書き出せない時は、画像なしで作り直す */
async function deckImageBlob(d, all, own = false) {
  try {
    await document.fonts.ready;
  } catch (e) {}
  const out = async noImg => {
    const cv = await deckImage(d, noImg, all, own),
      blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.93));
    cv.width = cv.height = 0; /* 大きな絵なので、すぐに片づける */
    if (!blob) throw new Error('blob');
    return blob;
  };
  return out(false).catch(() => out(true));
}
/* デッキ画像を { blob, url } にする（1つのデッキの画面用） */
let deckImgURL = '';
async function deckImageURL(d, all, own = false) {
  const blob = await deckImageBlob(d, all, own);
  if (deckImgURL) URL.revokeObjectURL(deckImgURL);
  return { blob, url: (deckImgURL = URL.createObjectURL(blob)) };
}
/* 画像を写真アプリに保存する（共有シートの「画像を保存」）。使えない環境なら false */
async function saveImageToPhotos(blob, fname) {
  try {
    const file = new File([blob], fname, { type: blob.type || 'image/jpeg' });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) return false;
    await navigator.share({ files: [file] });
    return true;
  } catch (e) {
    /* 共有シートを閉じただけ（キャンセル）なら、ほかの方法は試さない */
    return !!(e && e.name === 'AbortError');
  }
}
/* デッキ一覧の並べ替え：左の「≡」をつかんで動かす（並び順は「自分で並べる」になる）。動きは shared/05a-sortable.js */
makeSortable(
  $('#dlist'),
  ids => {
    ids.forEach((id, n) => {
      const d = DECKS.find(x => x.id === id);
      if (d) d.order = n;
    });
    if (deckListSort !== 'manual') {
      deckListSort = 'manual';
      store.set('vbsim.deckSort2', deckListSort);
    }
    saveDecks();
  },
  () => renderDeckList(),
);

window.addEventListener('beforeunload', e => {
  if (deckMode === 'edit' && draftDirty) e.preventDefault();
});
/* 「カードを探す」の画像表示：カード画像を列で並べ、下に −・枚数・＋（画像をタップで詳細） */
let poolView = store.get('vbsim.poolView', 'grid'),
  poolCols = store.get('vbsim.poolCols', 4);
/* 「チャンネルを選ぶ・変える」「デッキのカード」 */
function goSide(b) {
  poolSide = b.dataset.side === '1';
  poolMax = 60;
  deckTab = 'pool';
  renderDecksKeep();
}
/* チャンネルの欄（にじななだけ。デッキ名のすぐ下） */
$('#dside')?.addEventListener('click', e => {
  const s = e.target.closest('[data-side]'),
    t = e.target.closest('[data-tile]');
  if (s) goSide(s);
  else if (t) tileDlg(t.dataset.tile); /* 絵：効果などの詳細 */
});
$('#dctl').addEventListener('click', e => {
  const s = e.target.closest('[data-side]');
  if (s) return goSide(s);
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
$('#dlist').addEventListener('click', e => {
  const b = e.target.closest('[data-deck]');
  if (Many.on) {
    const p = b?.dataset.deck || e.target.closest('[data-pick]')?.dataset.pick;
    return p && Many.toggle(p);
  }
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
$('#dnew').addEventListener('click', () => {
  const d = { id: 'd' + Date.now(), name: '', cards: {}, updated: Date.now() };
  openDeck(d, true);
  deckTab = 'pool';
  renderDecks();
  window.scrollTo(0, 0);
});
let deckImgAll = store.get('vbsim.deckImgAll', false),
  deckImgOwn = store.get('vbsim.deckImgOwn', false) === true; /* 持っている枚数を表示（ユーザー用だけ。16p-own.js） */
$('#dimg').addEventListener('click', () => showDeckImage());
/* 画像のファイル名 */
const deckImgName = d =>
  (String(d.name)
    .replace(/[\\/:*?"<>|#&'%]/g, '')
    .trim() || 'deck') +
  (deckImgAll ? '' : '_まとめ') +
  '.jpg';
/* デッキ画像の表示と保存。「まとめて表示」「通常表示」を切り替えられる（選んだ方を覚えておく） */
async function showDeckImage() {
  const d = edDeck();
  if (!d) return;
  toast('画像を作っています…');
  let im;
  try {
    im = await deckImageURL(d, deckImgAll, deckImgOwn && typeof Own !== 'undefined');
  } catch (e) {
    return toast('画像を作れませんでした');
  }
  const { blob, url } = im;
  const fname = deckImgName(d);
  openDlg(
    `<h3>デッキ画像</h3><div class="seg dimgmode"><label><input type="radio" name="dimgm" value="0"${deckImgAll ? '' : ' checked'}>まとめて表示</label><label><input type="radio" name="dimgm" value="1"${deckImgAll ? ' checked' : ''}>通常表示（${DECK_N}枚）</label></div>${typeof Own === 'undefined' ? '' : `<label class="row mb6"><input type="checkbox" id="dimgown"${deckImgOwn ? ' checked' : ''}>持っている枚数を表示</label>`}<img src="${url}" alt="${esc(d.name)}" style="width:100%;border-radius:8px"><p class="mute m0">うまく保存できない時は、画像を長押しして「写真に追加」（「画像を保存」）を選んでください</p><div class="row"><button type="button" id="dimgsave" class="hot">写真に保存</button><button value="x">閉じる</button></div>`,
  );
  for (const r of document.querySelectorAll('input[name=dimgm]'))
    r.onchange = () => {
      deckImgAll = r.value === '1';
      store.set('vbsim.deckImgAll', deckImgAll);
      showDeckImage();
    };
  if ($('#dimgown'))
    $('#dimgown').onchange = e => {
      deckImgOwn = e.target.checked;
      store.set('vbsim.deckImgOwn', deckImgOwn);
      showDeckImage();
    };
  $('#dimgsave').onclick = async () => {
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

/* ---------- カードの1行・1枚 ---------- */
/* 持っている枚数の札（16p-own.js。ユーザー用だけ） */
const ownTagOf = (c, d, min) => (typeof Own === 'undefined' ? '' : Own.tag(c, d.cards[c.id] || 0, min));
/* −・枚数・＋ のボタン */
const cntH = (id, n, cls = '') => `<div class="cnt${cls}"><button data-dm="${esc(id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(id)}" aria-label="増やす">＋</button></div>`;
function poolRow(c, d) {
  const n = d.cards[c.id] || 0,
    isK = keyCard(d)?.id === c.id;
  return `<div class="pr${n ? ' in' : ''}">${deckTab === 'deck' ? `<button class="kbtn${isK ? ' on' : ''}" data-key="${esc(c.id)}" aria-label="キーカードにする" title="キーカードにする">${isK ? '★' : '☆'}</button>` : ''}<div class="prl pi" data-ci="${esc(c.id)}">${IMG[c.id] ? `<span class="pth big" style="${imgCss(c.id)}"></span>` : ''}<div>${DV.row(c, d)}${ownTagOf(c, d)}</div></div>
${cntH(c.id, n)}</div>`;
}
function poolTile(c, d) {
  const n = d.cards[c.id] || 0;
  return `<div class="ct${n ? ' in' : ''}"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-ci="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(DV.st(c))}</span>`}${n ? `<span class="ctn">${n}</span>` : ''}${ownTagOf(c, d)}</button>${cntH(c.id, n, ' sm')}</div>`;
}
/* カード1種類の設定（デッキの枚数を大きく、持っている枚数は下に小さく。「デッキの中身」から開いた時は、キーカードとラベルも） */
function tileDlg(id) {
  const d = edDeck(),
    c = card(id);
  if (!d || !c) return;
  const n = d.cards[id] || 0,
    full = deckTab === 'deck'; /* 探す画面からは枚数だけ（続けて押せるように、ボタンの位置を動かさない） */
  openDlg(`${cardInfo(c)}
${full && DV.dlg ? DV.dlg(d, c) + '\n' : ''}<div class="ownr"><span class="ownl">デッキの枚数<small class="bad" id="dnmsg" role="status"></small></span><button type="button" data-tn="-1" aria-label="デッキから1枚減らす"${n ? '' : ' disabled'}>−</button><b aria-live="polite">${n}<small>枚</small></b><button type="button" class="hot" data-tn="1" aria-label="デッキに1枚増やす">＋</button></div>${typeof Own === 'undefined' ? '' : Own.row(c, true)}${full ? `<button type="button" data-tk="1">${keyCard(d)?.id === id ? '★ キーカード' : '☆ キーカードにする'}</button>` : ''}
<button value="x" class="pri">閉じる</button>`);
  dlgf.onclick = e => {
    const b = e.target.closest('[data-setr],[data-prim],[data-tn],[data-tk]');
    if (!b) return;
    if (b.dataset.tn) {
      if (+b.dataset.tn > 0 && !canAdd(d, id)) {
        /* お知らせ（toast）はこの画面のうしろにかくれるので、枚数の横にも出す */
        const t = $('.toast');
        $('#dnmsg').textContent = t && !t.hidden ? t.textContent : '';
        return;
      }
      if (+b.dataset.tn > 0 && DV.side?.is(c)) poolSide = null; /* 選んだら、デッキのカードを探す画面へ */
      d.cards[id] = (d.cards[id] || 0) + +b.dataset.tn;
      if (d.cards[id] <= 0) delete d.cards[id];
    } else if (b.dataset.tk) {
      if (d.key === id) delete d.key;
      else d.key = id;
    } else DV.act(b, d, c);
    markDirty();
    if (d.cards[id] || deckTab === 'pool') tileDlg(id);
    else dlg.close();
  };
}
/* ---------- 描画 ---------- */
/* デッキの中身を、いまの並べ方で */
function deckCards(d) {
  const cs = Object.keys(d.cards)
    .map(id => card(id))
    .filter(Boolean);
  return (DV.sorts[deckCardSort] || Object.values(DV.sorts)[0])[1](cs, d);
}
/* 別に出すカード（DV.side）の欄 */
const sideOf = d => Object.keys(d.cards).map(id => card(id)).filter(c => c && DV.side?.is(c));
function sideHTML(d) {
  if (!DV.side) return '';
  const L = sideOf(d),
    n = esc(DV.side.n);
  const c = L[0],
    b = `<button type="button" data-side="1">${c ? '変える' : n + 'を選ぶ'}</button>`;
  if (!c) return `<section class="dside" aria-label="${n}"><p class="bad m0">${n}：まだ選んでいません</p>${b}</section>`;
  /* 絵は切らずに、もとの向き（チャンネルは横長）で出す */
  return `<section class="dside" aria-label="${n}"><button class="tile${IMG[c.id] ? ' pic' : ''}" data-tile="${esc(c.id)}" style="${DV.tile(c, d)[0]}" aria-label="${esc(c.name)}">${IMG[c.id] ? `<img src="${IMG[c.id]}" alt="">` : esc(c.name)}</button><div>${DV.row(c, d, true)}${ownTagOf(c, d)}</div>${b}</section>`;
}
/* どのゲームにもある並べ方 */
const DSORT = {
  no: ['番号順', cs => cs.sort((a, b) => byKind(a, b) || byNo(a, b))],
  name: ['名前順', cs => sortCards(cs, 'name')],
  count: ['枚数が多い順', (cs, d) => cs.sort((a, b) => d.cards[b.id] - d.cards[a.id] || byNo(a, b))],
};
function deckTabHTML(d, k) {
  if (!DV.sorts[deckCardSort]) deckCardSort = Object.keys(DV.sorts)[0];
  $('#dctl').innerHTML =
    `${DV.chips ? `<div class="rchips">${DV.chips(k, d)}<span class="rchip out${k.n !== DECK_N ? ' bad' : ''}">デッキ ${k.n}/${DECK_N}</span></div>` : ''}${DV.curve?.(d) || ''}
<div class="dtool"><span class="seg2"><button data-dv="grid" class="${deckView === 'grid' ? 'on' : ''}">画像</button><button data-dv="list" class="${deckView === 'list' ? 'on' : ''}">リスト</button></span><select id="dcs" aria-label="カードの並び順">${Object.entries(DV.sorts).map(([v, [t]]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
  $('#dcs').value = deckCardSort;
  const cs = deckCards(d).filter(c => !DV.side?.is(c)),
    kk = keyCard(d),
    miss = Object.keys(d.cards).filter(id => !card(id));
  const missHTML = miss.length ? `<p class="bad">未登録のカード：${esc(miss.join('、'))}</p>` : '';
  if (!cs.length)
    return (
      '<p class="mute">まだカードがありません。「カードを探す」から＋で追加してください。</p>' + missHTML
    );
  if (deckView === 'list') return cs.map(c => poolRow(c, d)).join('') + missHTML;
  const first = new Set();
  return (
    `<div class="tgrid">${cs
      .flatMap(c => Array(d.cards[c.id]).fill(c))
      .map(c => {
        const top1 = !first.has(c.id), /* 同じカードは、1枚目にだけ★と持っている枚数を付ける */
          star = kk && kk.id === c.id && top1;
        first.add(c.id);
        const [rc, more] = DV.tile(c, d);
        return `<button class="tile${c.type === 'event' ? ' ev' : ''}" data-tile="${esc(c.id)}" style="${IMG[c.id] ? imgCss(c.id) + ';' : ''}${rc}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : esc(c.name)}${star ? '<span class="tk">★</span>' : ''}${more}${top1 ? ownTagOf(c, d, true) : ''}</button>`;
      })
      .join('')}</div>` + missHTML
  );
}
function keyCard(d) {
  if (d.key && d.cards[d.key] && card(d.key)) return card(d.key);
  let best = null,
    bn = -1;
  for (const [id, n] of Object.entries(d.cards)) {
    const c = card(id);
    if (!c) continue;
    const sc = DV.keyPt(c, n);
    if (sc > bn) {
      bn = sc;
      best = c;
    }
  }
  return best;
}
function renderDecks() {
  DV.init?.();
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
  if (DV.side) $('#dside').innerHTML = sideHTML(d);
  $('#dstat').innerHTML =
    `<div class="dbar${k.n === DECK_N ? ' full' : ''}"><i style="width:${Math.min(100, (k.n / DECK_N) * 100)}%"></i></div><div class="dst"><span class="${k.n === DECK_N ? 'ok' : k.n > DECK_N ? 'bad' : ''}">${k.n} / ${DECK_N}枚</span>${DV.stat(k)}</div>${k.errs.length ? `<div class="bad fs13">${esc(k.errs.join('、'))}</div>` : ''}`;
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
    $('#pool').classList.remove('cgrid', 'wide');
    $('#pool').innerHTML = deckTabHTML(d, k);
    return;
  }
  const side = !!DV.side && (poolSide ?? !sideOf(d).length);
  $('#dctl').innerHTML = DV.side ? `<div class="seg2 dsw">${[[1, DV.side.n], [0, 'デッキのカード']].map(([v, t]) => `<button type="button" data-side="${v}" class="${side === !!v ? 'on' : ''}" aria-pressed="${side === !!v}">${esc(t)}</button>`).join('')}</div>` : '';
  const [list, found] = DV.pool(k, side);
  $('#dres').textContent = found;
  const grid = poolView === 'grid';
  $('#pool').classList.toggle('cgrid', grid);
  /* 別に出すカード（チャンネル）は横長なので、いつも2列 */
  $('#pool').classList.toggle('wide', grid && side);
  if (side) $('#dcols').hidden = true;
  setCols($('#pool'), side ? 2 : poolCols);
  endless($('#pool'), list, poolMax, 60, c => (grid ? poolTile(c, d) : poolRow(c, d)), n => (poolMax = n), '<p class="mute">条件に合うカードがありません。</p>');
}
/* ---------- 操作 ---------- */
$('#pool').addEventListener('click', e => {
  const tl = e.target.closest('[data-tile],[data-rl]');
  if (tl) return tileDlg(tl.dataset.tile || tl.dataset.rl);
  const ci = e.target.closest('[data-ci]');
  if (ci) tileDlg(ci.dataset.ci);
});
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
  if (p && DV.side?.is(card(p.dataset.dp))) poolSide = null; /* 選んだら、デッキのカードを探す画面へ */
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
    d.name = $('#dname').value.slice(0, 60);
    draftDirty = true;
    saveBtn();
  }
});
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
/* デッキを消す（id の並び）。「まとめて編集」（05d-deck-many.js）と共用 */
function dropDecks(ids) {
  const gone = new Set(ids);
  DECKS = DECKS.filter(x => !gone.has(x.id));
  for (const id of gone) {
    deckGone.add(id);
    if (typeof markDead === 'function') markDead(id); /* アカウントに自動で保存するゲーム */
  }
  saveDecks();
  if (gone.has(curDeck)) curDeck = DECKS[0]?.id;
}
$('#ddel').addEventListener('click', () => {
  if (!draft) return;
  const s = DECKS.find(x => x.id === draft.id);
  confirmDlg(`「${draft.name}」を削除しますか？`, () => {
    if (s) dropDecks([s.id]);
    curDeck = DECKS[0]?.id;
    draft = null;
    draftDirty = false;
    deckMode = 'list';
    renderDecks();
  });
});

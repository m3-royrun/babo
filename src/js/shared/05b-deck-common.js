/* バボカ!!BREAK 対戦シミュレーター — 05b-deck-common.js
 * デッキ画面のうち、ばぼるーむ（05-deck.js）とほろるーむ（horo/js/deck.js）で同じ部分
 * ゲームごとにちがうもの（DECK_N・deckCheck・keyCard・madeAt・renderDecks・deckImage など）は、それぞれのファイルにある
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

const edDeck = () => (deckMode === 'edit' ? draft : null);
function openDeck(d, dirty = false) {
  draft = structuredClone(d);
  curDeck = d.id;
  draftDirty = dirty;
  deckMode = 'edit';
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
      return `<div class="dkw" data-row="${esc(x.id)}"><span class="dh" data-dh="${esc(x.id)}" aria-label="ドラッグで並べ替え" title="ドラッグで並べ替え">≡</span><button class="dk" data-deck="${esc(x.id)}"><span class="kc" style="${kc ? imgCss(kc.id) : ''}">${kc && !IMG[kc.id] ? esc(kc.name) : kc ? '' : 'カードなし'}</span><span class="dn">${esc(x.name)}${kc ? `<span class="kn">★ ${esc(kc.name)}</span>` : ''}</span><span class="dm"><span class="${k.errs.length ? 'bad' : 'ok'}">${k.n}/${DECK_N}${k.errs.length ? '' : ' ✓'}</span>${x.updated ? '<br>' + mmdd(x.updated) : ''}</span></button></div>`;
    }).join('') || '<p class="mute">デッキがありません。右下の「＋」で作れます。</p>';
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
/* デッキ画像を作って data URL にする。カード画像のせいで書き出せない時は、画像なしで作り直す */
async function deckImageURL(d, all) {
  try {
    await document.fonts.ready;
  } catch (e) {}
  let cv = await deckImage(d, false, all);
  try {
    return { cv, url: cv.toDataURL('image/png') };
  } catch (e) {
    cv = await deckImage(d, true, all);
    return { cv, url: cv.toDataURL('image/png') };
  }
}
/* 画像を写真アプリに保存する（共有シートの「画像を保存」）。使えない環境なら false */
async function saveImageToPhotos(blob, fname) {
  try {
    const file = new File([blob], fname, { type: blob.type || 'image/png' });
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
$('#dnew').addEventListener('click', () => {
  const d = { id: 'd' + Date.now(), name: '', cards: {}, updated: Date.now() };
  openDeck(d, true);
  deckTab = 'pool';
  renderDecks();
  window.scrollTo(0, 0);
});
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

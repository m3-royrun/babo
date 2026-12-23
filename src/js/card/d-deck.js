/* デッキを組むカードゲームの共通部分 — d-deck.js：デッキ画面の操作 */
/* ========== デッキ画面 ========== */
let curDeck = DECKS[0]?.id || null;
/* 編集中のデッキは「下書き」（コピー）。「デッキを保存」を押すまで DECKS には書き込まない */
let draft = null,
  draftDirty = false;
const DECK_N = 50, SAME_N = 4;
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
let deckView = store.get('vbsim.deckView', 'grid'),
  deckCardSort = store.get('vbsim.deckCardSort', 'cost'),
  deckListSort = store.get('vbsim.deckSort2', 'manual');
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
function poolTile(c, d) {
  const n = d.cards[c.id] || 0;
  return `<div class="ct${n ? ' in' : ''}"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-ci="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(stStr(c))}</span>`}${n ? `<span class="ctn">${n}</span>` : ''}</button><div class="cnt sm"><button data-dm="${esc(c.id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(c.id)}" aria-label="増やす">＋</button></div></div>`;
}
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

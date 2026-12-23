/* デッキを組むカードゲームの共通部分 — d-deck.js：デッキ画面
 * ゲームごとの決まり（deckCheck・canAdd）と、画面の言葉・並べ方（DV）・画像の色（DIMG）は、各ゲームの deck.js */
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
/* ---------- 描画 ---------- */
/* 条件に合うカードの枚数の合計 */
const sumBy = (d, f) => Object.entries(d.cards).reduce((t, [i, n]) => { const c = card(i); return t + (c && f(c) ? n : 0); }, 0);
/* コスト（レベル）ごとの枚数 */
function curveHTML(d) {
  const v = Array.from({ length: 10 }, (_, i) => sumBy(d, c => !DV.noCurve(c) && Math.min(9, Math.max(0, c.cost - DV.from)) === i)), m = Math.max(1, ...v), at = i => i + DV.from;
  return `<div class="curve" role="img" aria-label="${DV.cost}ごとの枚数：${v.map((n, i) => `${DV.cost}${at(i)}が${n}枚`).join('、')}">${v.map((n, i) => `<div><b>${n || ''}</b><i style="height:${(n / m) * 38}px"></i><span>${at(i)}</span></div>`).join('')}</div>`;
}
function deckCards(d) {
  const cs = Object.keys(d.cards)
      .map(id => card(id))
      .filter(Boolean);
  if (deckCardSort === 'name') return sortCards(cs, 'name');
  if (deckCardSort === 'count') return cs.sort((a, b) => d.cards[b.id] - d.cards[a.id] || byNo(a, b));
  if (deckCardSort === 'cost') return cs.sort(cardOrd);
  if (deckCardSort === 'color') return cs.sort(DV.byCol);
  if (deckCardSort === 'pow') return sortCards(cs, 'pow');
  if (deckCardSort === 'no')
    return cs.sort((a, b) => byKind(a, b) || byNo(a, b));
  return cs.sort(cardOrd);
}
function deckTabHTML(d, k) {
  $('#dctl').innerHTML =
    `<div class="rchips">${DV.chips(k)}<span class="rchip out${k.n !== DECK_N ? ' bad' : ''}">デッキ ${k.n}/${DECK_N}</span></div>${curveHTML(d)}
<div class="dtool"><span class="seg2"><button data-dv="grid" class="${deckView === 'grid' ? 'on' : ''}">画像</button><button data-dv="list" class="${deckView === 'list' ? 'on' : ''}">リスト</button></span><select id="dcs" aria-label="カードの並び順"><option value="cost">${DV.cost}順</option><option value="no">番号順</option><option value="name">名前順</option><option value="pow">パワーが高い順</option><option value="color">${DV.colName}</option><option value="count">枚数が多い順</option></select></div>`;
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
    $('#pool').classList.remove('cgrid');
    $('#pool').innerHTML = deckTabHTML(d, k);
    return;
  }
  $('#dctl').innerHTML = '';
  deckF.draw($('#dfw'));
  const list = deckF.apply(DV.pool(k));
  $('#dres').textContent = DV.found(k, list.length);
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

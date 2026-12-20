/* バボカ!!BREAK 対戦シミュレーター — 05-deck.js
 * デッキ画面：一覧・編集・絞り込み・ラベル・デッキ画像の保存
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== デッキ画面 ========== */
let curDeck = DECKS[0]?.id || null;
/* 編集中のデッキは「下書き」（コピー）。「デッキを保存」を押すまで DECKS には書き込まない */
let draft = null,
  draftDirty = false;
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
window.addEventListener('beforeunload', e => {
  if (deckMode === 'edit' && draftDirty) e.preventDefault();
});
/* スクロール位置を保ったままデッキ画面を描き直す */
function renderDecksKeep() {
  const y = window.scrollY;
  renderDecks();
  window.scrollTo(0, y);
}
function deckCheck(d) {
  let n = 0,
    e = 0,
    miss = 0;
  for (const [id, k] of Object.entries(d.cards)) {
    const c = card(id);
    if (!c) {
      miss += k;
      continue;
    }
    n += k;
    if (c.type === 'event') e += k;
  }
  const errs = [];
  if (n !== 40) errs.push(`40枚ちょうどが必要（現在${n}枚）`);
  if (e > 8) errs.push(`イベントは8枚以下（現在${e}枚）`);
  if (miss) errs.push(`未登録カード${miss}枚`);
  return { n, e, c: n - e, errs };
}
let deckTab = 'pool',
  poolMax = 60;
const PTOPT = `<option value="">－</option>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option value="e${n}">${n}</option>`).join('')}${[1, 2, 3, 4, 5, 6].map(n => `<option value="g${n}">${n}以上</option>`).join('')}<option value="x">－のみ</option>`;
/* 所属の選択肢（いまのカードにある所属だけ・五十音順）。デッキ画面とカードリストで使う */
const affOptions = () =>
  affList()
    .filter(a => DB.some(c => affsOf(c).includes(a)))
    .sort((a, b) => a.localeCompare(b, 'ja'))
    .map(a => `<option>${esc(a)}</option>`)
    .join('');
function initDeckFilters() {
  const keep = id => $(id).value;
  const af = keep('#faf');
  $('#faf').innerHTML =
    '<option value="">すべて</option>' + affOptions();
  $('#faf').value = af;
  const po = keep('#fpo'),
    ps = new Set();
  DB.forEach(c =>
    posSet(c).forEach(x => {
      if (x && x !== '-') ps.add(x);
    }),
  );
  const ord = ['WS', 'MB', 'S', 'Li', 'OP'];
  $('#fpo').innerHTML =
    '<option value="">すべて</option>' +
    [...ps]
      .sort((a, b) => (ord.indexOf(a) + 1 || 9) - (ord.indexOf(b) + 1 || 9) || a.localeCompare(b, 'ja'))
      .map(x => `<option>${esc(x)}</option>`)
      .join('');
  $('#fpo').value = po;
  if ($('#fph').options.length < 2)
    $('#fph').innerHTML =
      '<option value="">すべて</option>' +
      Object.entries(PH)
        .map(([k, n]) => `<option value="${k}">${n}</option>`)
        .join('');
  if (!$('#fpts').children.length)
    $('#fpts').innerHTML = P.map(k => `<label>${PN[k]}<select data-pt="${k}">${PTOPT}</select></label>`).join(
      '',
    );
}
function deckFilter() {
  const w = wordsOf($('#df').value),
    ty = $('#fty').value,
    af = $('#faf').value,
    gr = $('#fgr').value,
    po = $('#fpo').value,
    ph = $('#fph').value,
    sk = $('#fsk').checked;
  const pts = [...document.querySelectorAll('[data-pt]')].map(e => [e.dataset.pt, e.value]).filter(x => x[1]);
  const n = [ty, af, gr, po, ph, sk ? 1 : ''].filter(Boolean).length + pts.length;
  $('#dfn').textContent = n ? n + '件' : '';
  return c => {
    if (!textHit(c, w)) return false;
    if (ty && c.type !== ty) return false;
    if (af && !affsOf(c).includes(af)) return false;
    if (gr && !String(c.grade + ' ' + c.aff).includes(gr)) return false;
    if (po && !posSet(c).includes(po)) return false;
    if (ph && !evPh(c).includes(ph)) return false;
    if (sk && !hasSkill(c)) return false;
    for (const [k, v] of pts) {
      const x = c[k];
      if (c.type === 'event') return false;
      if (v === 'x') {
        if (x != null) return false;
      } else if (x == null) return false;
      else if (v[0] === 'e' && x !== +v.slice(1)) return false;
      else if (v[0] === 'g' && x < +v.slice(1)) return false;
    }
    return true;
  };
}
function poolRow(c, d) {
  const n = d.cards[c.id] || 0,
    kk = keyCard(d),
    isK = kk && kk.id === c.id;
  return `<div class="pr${n ? ' in' : ''}">${deckTab === 'deck' ? `<button class="kbtn${isK ? ' on' : ''}" data-key="${esc(c.id)}" aria-label="キーカードにする" title="キーカードにする">${isK ? '★' : '☆'}</button>` : ''}<div class="prl pi" data-ci="${esc(c.id)}">${IMG[c.id] ? `<span class="pth big" style="${imgCss(c.id)}"></span>` : ''}<div><div class="nm">${
    deckTab === 'deck' && c.type === 'char'
      ? rolesOf(d, c)
          .map(r => `<button class="rlab" data-rl="${esc(c.id)}" style="${rcVar(r)}">${RN[r]}</button> `)
          .join('')
      : ''
  }${esc(c.name)}</div><div class="mute fs13">${esc(
    c.type === 'event'
      ? 'イベント・' +
          evPh(c)
            .map(p => PH[p])
            .join('/')
      : posSet(c).join('/'),
  )} ${esc(
    affsOf(c)
      .filter(a => !/^\d年$/.test(a))
      .join('/'),
  )} ${esc(c.grade || '')}</div>${c.type === 'char' ? `<div class="pst2">${P.map(p => `<span>${PS[p]}<b>${c[p] == null ? '－' : c[p]}</b></span>`).join('')}${hasSkill(c) ? '<span>スキルあり</span>' : ''}</div>` : ''}</div></div>
<div class="cnt"><button data-dm="${esc(c.id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(c.id)}" aria-label="増やす">＋</button></div></div>`;
}
let deckMode = 'list';
/* ---------- 役割ラベル（デッキ内のキャラに付ける） ---------- */
const ROLES = ['sv', 'bl', 'rc', 'ts', 'at', 'free'],
  RN = { sv: 'サーブ', bl: 'ブロック', rc: 'レシーブ', ts: 'トス', at: 'アタック', free: 'フリー' };
/* ラベルは1枚に複数付けられる（保存形式：カードID → ラベルの配列。古い文字列形式も読める） */
function rolesOf(d, c) {
  if (c.type === 'event') return [];
  const v = d.roles && d.roles[c.id],
    a = (Array.isArray(v) ? v : v ? [v] : []).filter(r => RN[r] && r !== 'free');
  if (!a.length) return ['free'];
  /* 先頭に保存されたラベルが「優先ラベル」（並び替えと枠の色に使う） */
  return [a[0], ...ROLES.filter(r => r !== a[0] && a.includes(r))];
}
const roleOf = (d, c) => (c.type === 'event' ? null : rolesOf(d, c)[0]);
const rcVar = r => (r ? `--rc:var(--r-${r})` : '');
let deckView = store.get('vbsim.deckView', 'grid'),
  deckCardSort = store.get('vbsim.deckCardSort', 'role'),
  deckListSort = store.get('vbsim.deckSort2', 'manual');
function deckCards(d) {
  const cs = Object.keys(d.cards)
      .map(id => card(id))
      .filter(Boolean),
    rk = c => (c.type === 'event' ? 99 : ROLES.indexOf(roleOf(d, c)));
  if (deckCardSort === 'name') return sortCards(cs, 'name');
  if (deckCardSort === 'count') return cs.sort((a, b) => d.cards[b.id] - d.cards[a.id] || byNo(a, b));
  if (deckCardSort === 'no')
    return cs.sort((a, b) => byKind(a, b) || byNo(a, b));
  return cs.sort((a, b) => rk(a) - rk(b) || byNo(a, b));
}
function deckTabHTML(d, k) {
  const cnt = {};
  for (const c of deckCards(d))
    if (c.type === 'char') for (const r of rolesOf(d, c)) cnt[r] = (cnt[r] || 0) + d.cards[c.id];
  $('#dctl').innerHTML =
    `<div class="rchips">${ROLES.map(r => `<span class="rchip" style="${rcVar(r)}">${RN[r]} ${cnt[r] || 0}</span>`).join('')}<span class="rchip out${k.e > 8 ? ' bad' : ''}">イベント ${k.e}/8</span><span class="rchip out${k.n !== 40 ? ' bad' : ''}">デッキ ${k.n}/40</span></div>
<div class="dtool"><span class="seg2"><button data-dv="grid" class="${deckView === 'grid' ? 'on' : ''}">画像</button><button data-dv="list" class="${deckView === 'list' ? 'on' : ''}">リスト</button></span><select id="dcs" aria-label="カードの並び順"><option value="role">ラベル順</option><option value="no">番号順</option><option value="name">名前順</option><option value="count">枚数が多い順</option></select></div>`;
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
        return `<button class="tile${c.type === 'event' ? ' ev' : ''}" data-tile="${esc(c.id)}" style="${IMG[c.id] ? imgCss(c.id) + ';' : ''}${rcVar(roleOf(d, c))}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : esc(c.name)}${star ? '<span class="tk">★</span>' : ''}${
          rolesOf(d, c).length > 1
            ? `<span class="rdots">${rolesOf(d, c)
                .map(r => `<i style="${rcVar(r)}"></i>`)
                .join('')}</span>`
            : ''
        }</button>`;
      })
      .join('')}</div>` + missHTML
  );
}
/* カード1種類の設定（ラベル・枚数・キーカード） */
function tileDlg(id) {
  const d = edDeck(),
    c = card(id);
  if (!d || !c) return;
  const n = d.cards[id] || 0,
    rs = rolesOf(d, c),
    kk = keyCard(d);
  openDlg(`${cardInfo(c)}
${c.type === 'char' ? `<div><span class="mute">ラベル（複数選べます。「フリー」を選ぶと他は外れます）</span><div class="rpick mt4">${ROLES.map(x => `<button type="button" data-setr="${x}" class="${rs.includes(x) ? 'on' : ''}" aria-pressed="${rs.includes(x)}" style="${rcVar(x)}">${rs.includes(x) ? '✓ ' : ''}${RN[x]}</button>`).join('')}</div></div>` : ''}
${rs.length > 1 ? `<div><span class="mute">並び替えで優先するラベル（ラベル順でこのラベルの場所に並びます）</span><div class="rchips">${rs.map(x => `<button type="button" data-prim="${x}" class="rlab${x === rs[0] ? ' on' : ''}" aria-pressed="${x === rs[0]}" style="${rcVar(x)}">${x === rs[0] ? '★ ' : ''}${RN[x]}</button>`).join('')}</div></div>` : ''}
<div class="row"><span class="mute">枚数</span><div class="cnt"><button type="button" data-tn="-1" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button type="button" data-tn="1" aria-label="増やす">＋</button></div><button type="button" data-tk="1">${kk && kk.id === id ? '★ キーカード' : '☆ キーカードにする'}</button></div>
<button value="x" class="pri">閉じる</button>`);
  dlgf.onclick = e => {
    const b = e.target.closest('[data-setr],[data-tn],[data-tk],[data-prim]');
    if (!b) return;
    if (b.dataset.setr) {
      d.roles = d.roles || {};
      const x = b.dataset.setr,
        cur = rolesOf(d, c).filter(r => r !== 'free');
      const next = x === 'free' ? [] : cur.includes(x) ? cur.filter(r => r !== x) : [...cur, x];
      const ord = ROLES.filter(r => next.includes(r)),
        prim = cur[0];
      if (next.length) d.roles[id] = next.includes(prim) ? [prim, ...ord.filter(r => r !== prim)] : ord;
      else d.roles[id] = ['free'];
    }
    if (b.dataset.prim) {
      const x = b.dataset.prim;
      d.roles = d.roles || {};
      d.roles[id] = [x, ...rolesOf(d, c).filter(r => r !== x && r !== 'free')];
    }
    if (b.dataset.tn) {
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
const madeAt = d => +String(d.id).replace(/\D/g, '').slice(0, 13) || 0;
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
function keyCard(d) {
  if (d.key && d.cards[d.key] && card(d.key)) return card(d.key);
  let best = null,
    bn = -1;
  for (const [id, n] of Object.entries(d.cards)) {
    const c = card(id);
    if (!c) continue;
    const sc = n * 10 + (c.type === 'char' ? 5 : 0) + (hasSkill(c) ? 2 : 0);
    if (sc > bn) {
      bn = sc;
      best = c;
    }
  }
  return best;
}
const mmdd = t => {
  if (!t) return '';
  const x = new Date(t);
  return String(x.getMonth() + 1).padStart(2, '0') + '/' + String(x.getDate()).padStart(2, '0');
};
function renderDeckList() {
  const L = sortedDecks(),
    man = deckListSort === 'manual';
  $('#dsort').value = deckListSort;
  $('#dcnt').textContent = DECKS.length ? DECKS.length + '個' : '';
  $('#dlist').innerHTML =
    L.map(x => {
      const k = deckCheck(x),
        kc = keyCard(x);
      return `<div class="dkw" data-row="${esc(x.id)}"><span class="dh" data-dh="${esc(x.id)}" aria-label="ドラッグで並べ替え" title="ドラッグで並べ替え">≡</span><button class="dk" data-deck="${esc(x.id)}"><span class="kc" style="${kc ? imgCss(kc.id) : ''}">${kc && !IMG[kc.id] ? esc(kc.name) : kc ? '' : 'カードなし'}</span><span class="dn">${esc(x.name)}${kc ? `<span class="kn">★ ${esc(kc.name)}</span>` : ''}</span><span class="dm"><span class="${k.errs.length ? 'bad' : 'ok'}">${k.n}/40${k.errs.length ? '' : ' ✓'}</span>${x.updated ? '<br>' + mmdd(x.updated) : ''}</span></button></div>`;
    }).join('') || '<p class="mute">デッキがありません。右下の「＋」で作れます。</p>';
}
/* デッキ一覧の並べ替え：左の「≡」をつかんで上下にドラッグ（並び順は「自分で並べる」になる） */
let dkDrag = null;
$('#dlist').addEventListener('pointerdown', e => {
  const h = e.target.closest('[data-dh]');
  if (!h) return;
  e.preventDefault();
  const row = h.closest('.dkw');
  dkDrag = { row, id: e.pointerId, y: e.clientY };
  row.classList.add('drag');
  h.setPointerCapture?.(e.pointerId);
});
window.addEventListener(
  'pointermove',
  e => {
    if (!dkDrag || e.pointerId !== dkDrag.id) return;
    e.preventDefault();
    const rows = [...$('#dlist').querySelectorAll('.dkw')].filter(r => r !== dkDrag.row);
    let before = null;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (e.clientY < b.top + b.height / 2) {
        before = r;
        break;
      }
    }
    if (before !== dkDrag.row.nextElementSibling) $('#dlist').insertBefore(dkDrag.row, before);
    /* 画面の端に来たらスクロール */
    if (e.clientY < 60) window.scrollBy(0, -12);
    else if (e.clientY > innerHeight - 60) window.scrollBy(0, 12);
  },
  { passive: false },
);
const dkDrop = () => {
  if (!dkDrag) return;
  dkDrag.row.classList.remove('drag');
  dkDrag = null;
  const ids = [...$('#dlist').querySelectorAll('.dkw')].map(r => r.dataset.row);
  ids.forEach((id, n) => {
    const d = DECKS.find(x => x.id === id);
    if (d) d.order = n;
  });
  if (deckListSort !== 'manual') {
    deckListSort = 'manual';
    store.set('vbsim.deckSort2', deckListSort);
  }
  saveDecks();
  renderDeckList();
};
window.addEventListener('pointerup', dkDrop);
window.addEventListener('pointercancel', dkDrop);
/* 「自分で並べる」の並びがまだないデッキに、更新順で番号をつける */
function ensureOrder() {
  if (!DECKS.some(d => d.order == null)) return;
  const prev = DECKS.slice().sort(
    (a, b) => (a.order ?? 1e15) - (b.order ?? 1e15) || (b.updated || 0) - (a.updated || 0),
  );
  prev.forEach((d, i) => (d.order = i));
  saveDecks();
}
function renderDecks() {
  initDeckFilters();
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
    `<div class="dbar${k.n === 40 ? ' full' : ''}"><i style="width:${Math.min(100, (k.n / 40) * 100)}%"></i></div><div class="dst"><span class="${k.n === 40 ? 'ok' : k.n > 40 ? 'bad' : ''}">${k.n} / 40枚</span><span>キャラ ${k.c}</span><span class="${k.e > 8 ? 'bad' : ''}">イベント ${k.e} / 8</span></div>${k.errs.length ? `<div class="bad fs13">${esc(k.errs.join('、'))}</div>` : ''}`;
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
  const f = deckFilter(),
    so = $('#fso').value;
  const list = sortCards(DB.filter(f), so);
  $('#dres').textContent = `${list.length}件`;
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
  return `<div class="ct${n ? ' in' : ''}"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-ci="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(c.type === 'event' ? 'イベント' : stStr(c))}</span>`}${n ? `<span class="ctn">${n}</span>` : ''}</button><div class="cnt sm"><button data-dm="${esc(c.id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(c.id)}" aria-label="増やす">＋</button></div></div>`;
}
/* 1行に並べる枚数（5・4・3・2・1）を選ぶボタン（右下） */
function colSelHTML(cur) {
  return [5, 4, 3, 2, 1].map(n => `<button type="button" data-cols="${n}" class="${n === cur ? 'on' : ''}" aria-label="${n}列">${n}</button>`).join('');
}
let dfT;
const refilter = () => {
  poolMax = 60;
  clearTimeout(dfT);
  dfT = setTimeout(renderDecks, 150);
};
$('#dfw').addEventListener('input', refilter);
$('#dfw').addEventListener('change', refilter);
$('#fclr').addEventListener('click', () => {
  ['#df', '#fty', '#faf', '#fgr', '#fpo', '#fph', '#fso'].forEach(s => ($(s).value = ''));
  $('#fsk').checked = false;
  document.querySelectorAll('[data-pt]').forEach(e => (e.value = ''));
  refilter();
});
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
  const tl = e.target.closest('[data-tile],[data-rl]');
  if (tl) return tileDlg(tl.dataset.tile || tl.dataset.rl);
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
    d.name = $('#dname').value || '無題';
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
/* デッキ画像。all=false（まとめて表示）：同じカードは1枚にまとめて「×枚数」を付ける。
   all=true（通常表示）：40枚をすべて並べる。
   見た目：黒地にスピード線と赤い斜めの帯。上にデッキ名・枚数・役割の内訳バー・キーカード */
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
  const RED = '#e0242b',
    GOLD = '#ffc400',
    F = "'M PLUS Rounded 1c', 'Noto Sans JP', sans-serif";
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement),
    roleCol = r => css.getPropertyValue('--r-' + r).trim() || '#9ca3af';
  const imgs = new Map();
  if (!noImg)
    await Promise.all(
      list.map(async c => imgs.set(c.id, okImg(IMG[c.id]) ? await loadImgEl(IMG[c.id]) : null)),
    );
  const poly = pts => {
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
  };

  /* ── 背景：ほぼ黒 → 右上に赤い光、左下にうっすら白い光 ── */
  x.fillStyle = '#0b0b0e';
  x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W * 0.88, -40, 0, W * 0.88, -40, 760);
  g.addColorStop(0, 'rgba(224,36,43,.42)');
  g.addColorStop(1, 'rgba(224,36,43,0)');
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
  g.addColorStop(1, '#ff5a3c');
  x.fillStyle = g;
  x.fillRect(0, 0, W, 6);

  /* ── 見出し ── */
  x.textBaseline = 'alphabetic';
  x.textAlign = 'left';
  /* 「DECK LIST」の赤い斜めタグ */
  x.font = `800 italic 18px ${F}`;
  const tag = all ? 'DECK LIST · 40' : 'DECK LIST';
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
  x.shadowColor = 'rgba(224,36,43,.55)';
  x.shadowBlur = 24;
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  wrapText(x, d.name, 0, 0, nameW, fs, 1);
  x.restore();
  /* 数字：CARDS / CHARA / EVENT */
  const stats = [
    [k.n, 'CARDS'],
    [k.c, 'CHARA'],
    [k.e, 'EVENT'],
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
  /* 役割の内訳バー */
  const cnt = {};
  for (const c of list) {
    const r = c.type === 'event' ? 'ev' : roleOf(d, c);
    cnt[r] = (cnt[r] || 0) + d.cards[c.id];
  }
  const segs = ROLES.filter(r => cnt[r])
    .map(r => [r, cnt[r], roleCol(r), RN[r]])
    .concat(cnt.ev ? [['ev', cnt.ev, '#e4e4e7', 'イベント']] : []);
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
    x.fillStyle = r === 'ev' ? '#111' : '#fff';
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
        c.type === 'char' ? P.map(p => PS[p] + (c[p] == null ? '－' : c[p])).join(' ') : 'イベント',
        cx + 8,
        cy + chh - (all ? 30 : 34),
      );
    }
    /* 下に役割の色の帯（イベントは白） */
    x.fillStyle = c.type === 'char' ? roleCol(roleOf(d, c)) : '#e4e4e7';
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

  /* ── 下：アプリ名と日付 ── */
  const fy = H - foot / 2 + 4;
  x.fillStyle = RED;
  poly([
    [pad + 6, fy - 9],
    [pad + 18, fy - 9],
    [pad + 12, fy + 9],
    [pad, fy + 9],
  ]);
  x.fill();
  x.font = `800 18px ${F}`;
  x.fillStyle = '#e4e4e7';
  x.textBaseline = 'middle';
  x.fillText('ばぼるーむ', pad + 28, fy);
  const dt = new Date(),
    ds = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')}`;
  x.font = `700 italic 16px ${F}`;
  x.fillStyle = '#71717a';
  x.textAlign = 'right';
  x.fillText(ds, W - pad, fy);
  x.textAlign = 'left';
  x.textBaseline = 'top';
  g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(224,36,43,0)');
  g.addColorStop(0.5, RED);
  g.addColorStop(1, 'rgba(224,36,43,0)');
  x.fillStyle = g;
  x.fillRect(0, H - 4, W, 4);
  return cv;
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
    `<h3>デッキ画像</h3><div class="seg dimgmode"><label><input type="radio" name="dimgm" value="0"${deckImgAll ? '' : ' checked'}>まとめて表示</label><label><input type="radio" name="dimgm" value="1"${deckImgAll ? ' checked' : ''}>通常表示（40枚）</label></div><img src="${url}" alt="${esc(d.name)}" style="width:100%;border-radius:8px"><p class="mute m0">うまく保存できない時は、画像を長押しして「写真に追加」（「画像を保存」）を選んでください</p><div class="row"><button type="button" id="dimgsave" class="hot">写真に保存</button><button value="x">閉じる</button></div>`,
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
/* 複製・取り込みは、新しいデッキの下書きとして開く（保存を押すまで一覧には入らない） */
$('#dcopy').addEventListener('click', () =>
  guardLeave(() => {
    const s = DECKS.find(x => x.id === curDeck) || draft;
    if (!s) return;
    const d = {
      id: 'd' + Date.now(),
      name: s.name + ' のコピー',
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
      saveDecks();
    }
    curDeck = DECKS[0]?.id;
    draft = null;
    draftDirty = false;
    deckMode = 'list';
    renderDecks();
  });
});

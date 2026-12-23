/* バボカ!!BREAK 対戦シミュレーター — 05-deck.js
 * デッキ画面：編集・絞り込み・ラベル・デッキ画像（一覧・保存など、ほろるーむと同じ部分は 05b-deck-common.js）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== デッキ画面 ========== */
let curDeck = DECKS[0]?.id || null;
/* 編集中のデッキは「下書き」（コピー）。「デッキを保存」を押すまで DECKS には書き込まない */
let draft = null,
  draftDirty = false;
/* デッキの枚数 */
const DECK_N = 40;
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
  if (n !== DECK_N) errs.push(`${DECK_N}枚ちょうどが必要（現在${n}枚）`);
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
    `<div class="rchips">${ROLES.map(r => `<span class="rchip" style="${rcVar(r)}">${RN[r]} ${cnt[r] || 0}</span>`).join('')}<span class="rchip out${k.e > 8 ? ' bad' : ''}">イベント ${k.e}/8</span><span class="rchip out${k.n !== DECK_N ? ' bad' : ''}">デッキ ${k.n}/${DECK_N}</span></div>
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
    `<div class="dbar${k.n === DECK_N ? ' full' : ''}"><i style="width:${Math.min(100, (k.n / DECK_N) * 100)}%"></i></div><div class="dst"><span class="${k.n === DECK_N ? 'ok' : k.n > DECK_N ? 'bad' : ''}">${k.n} / ${DECK_N}枚</span><span>キャラ ${k.c}</span><span class="${k.e > 8 ? 'bad' : ''}">イベント ${k.e} / 8</span></div>${k.errs.length ? `<div class="bad fs13">${esc(k.errs.join('、'))}</div>` : ''}`;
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
function poolTile(c, d) {
  const n = d.cards[c.id] || 0;
  return `<div class="ct${n ? ' in' : ''}"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-ci="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(c.type === 'event' ? 'イベント' : stStr(c))}</span>`}${n ? `<span class="ctn">${n}</span>` : ''}</button><div class="cnt sm"><button data-dm="${esc(c.id)}" aria-label="減らす"${n ? '' : ' disabled'}>−</button><b>${n}</b><button data-dp="${esc(c.id)}" aria-label="増やす">＋</button></div></div>`;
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
/* デッキ画像（描くのは 05c-deck-image.js） */
const roleCol = r => getComputedStyle(document.documentElement).getPropertyValue('--r-' + r).trim() || '#9ca3af';
const DIMG = {
  main: '#e0242b', rgb: '224,36,43', gold: '#ffc400', bg: '#0b0b0e', line: '#ff5a3c',
  font: "'M PLUS Rounded 1c', 'Noto Sans JP', sans-serif",
  stats: k => [[k.c, 'CHARA'], [k.e, 'EVENT']],
  segs(d, k, list) {
    const cnt = {};
    for (const c of list) {
      const r = c.type === 'event' ? 'ev' : roleOf(d, c);
      cnt[r] = (cnt[r] || 0) + d.cards[c.id];
    }
    return ROLES.filter(r => cnt[r])
      .map(r => [cnt[r], roleCol(r), RN[r]])
      .concat(cnt.ev ? [[cnt.ev, '#e4e4e7', 'イベント', '#111']] : []);
  },
  cols: (c, d) => [c.type === 'char' ? roleCol(roleOf(d, c)) : '#e4e4e7'],
  sub: c => (c.type === 'char' ? P.map(p => PS[p] + (c[p] == null ? '－' : c[p])).join(' ') : 'イベント'),
};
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

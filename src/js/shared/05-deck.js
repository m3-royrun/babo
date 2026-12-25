/* バボカ!!BREAK 対戦シミュレーター — 05-deck.js
 * デッキ画面のうち、ばぼるーむだけの部分：枚数の決まり・絞り込み・役割ラベル・デッキ画像の色（画面の本体は 05b-deck-common.js）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== デッキ画面 ========== */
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
const PTOPT = `<option value="">－</option>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option value="e${n}">${n}</option>`).join('')}${[1, 2, 3, 4, 5, 6].map(n => `<option value="g${n}">${n}以上</option>`).join('')}<option value="x">－のみ</option>`;
const canAdd = () => true; /* 同じカードの枚数に決まりはない */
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
let deckCardSort = store.get('vbsim.deckCardSort', 'role');
const roleOf = (d, c) => (c.type === 'event' ? null : rolesOf(d, c)[0]);
const rcVar = r => (r ? `--rc:var(--r-${r})` : '');
const madeAt = d => +String(d.id).replace(/\D/g, '').slice(0, 13) || 0;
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
/* 05b-deck-common.js に渡す、このゲームだけの値 */
const DV = {
  init: initDeckFilters,
  keyPt: (c, n) => n * 10 + (c.type === 'char' ? 5 : 0) + (hasSkill(c) ? 2 : 0),
  stat: k => `<span>キャラ ${k.c}</span><span class="${k.e > 8 ? 'bad' : ''}">イベント ${k.e} / 8</span>`,
  chips(k, d) {
    const cnt = {};
    for (const c of deckCards(d)) if (c.type === 'char') for (const r of rolesOf(d, c)) cnt[r] = (cnt[r] || 0) + d.cards[c.id];
    return `${ROLES.map(r => `<span class="rchip" style="${rcVar(r)}">${RN[r]} ${cnt[r] || 0}</span>`).join('')}<span class="rchip out${k.e > 8 ? ' bad' : ''}">イベント ${k.e}/8</span>`;
  },
  sorts: {
    role: ['ラベル順', (cs, d) => {
      const rk = c => (c.type === 'event' ? 99 : ROLES.indexOf(roleOf(d, c)));
      return cs.sort((a, b) => rk(a) - rk(b) || byNo(a, b));
    }],
    ...DSORT,
  },
  pool() {
    const list = sortCards(DB.filter(deckFilter()), $('#fso').value);
    return [list, `${list.length}件`];
  },
  row(c, d) {
    const char = c.type === 'char',
      labs = deckTab === 'deck' && char ? rolesOf(d, c).map(r => `<button class="rlab" data-rl="${esc(c.id)}" style="${rcVar(r)}">${RN[r]}</button> `) : [],
      pos = char ? posSet(c) : ['イベント・' + evPh(c).map(p => PH[p]).join('/')],
      aff = affsOf(c).filter(a => !/^\d年$/.test(a));
    return `<div class="nm">${labs.join('')}${esc(c.name)}</div><div class="mute fs13">${esc(pos.join('/'))} ${esc(aff.join('/'))} ${esc(c.grade || '')}</div>${char ? `<div class="pst2">${P.map(p => `<span>${PS[p]}<b>${c[p] == null ? '－' : c[p]}</b></span>`).join('')}${hasSkill(c) ? '<span>スキルあり</span>' : ''}</div>` : ''}`;
  },
  st: c => (c.type === 'event' ? 'イベント' : stStr(c)),
  tile(c, d) {
    const rs = rolesOf(d, c);
    return [rcVar(roleOf(d, c)), rs.length > 1 ? `<span class="rdots">${rs.map(r => `<i style="${rcVar(r)}"></i>`).join('')}</span>` : ''];
  },
  /* カード1種類の画面：ラベルを選ぶ */
  dlg(d, c) {
    const rs = rolesOf(d, c);
    return `${c.type === 'char' ? `<div><span class="mute">ラベル（複数選べます。「フリー」を選ぶと他は外れます）</span><div class="rpick mt4">${ROLES.map(x => `<button type="button" data-setr="${x}" class="${rs.includes(x) ? 'on' : ''}" aria-pressed="${rs.includes(x)}" style="${rcVar(x)}">${rs.includes(x) ? '✓ ' : ''}${RN[x]}</button>`).join('')}</div></div>` : ''}
${rs.length > 1 ? `<div><span class="mute">並び替えで優先するラベル（ラベル順でこのラベルの場所に並びます）</span><div class="rchips">${rs.map(x => `<button type="button" data-prim="${x}" class="rlab${x === rs[0] ? ' on' : ''}" aria-pressed="${x === rs[0]}" style="${rcVar(x)}">${x === rs[0] ? '★ ' : ''}${RN[x]}</button>`).join('')}</div></div>` : ''}`;
  },
  act(b, d, c) {
    const cur = rolesOf(d, c).filter(r => r !== 'free'),
      x = b.dataset.setr || b.dataset.prim;
    d.roles = d.roles || {};
    if (b.dataset.prim) return (d.roles[c.id] = [x, ...cur.filter(r => r !== x)]);
    const next = x === 'free' ? [] : cur.includes(x) ? cur.filter(r => r !== x) : [...cur, x],
      ord = ROLES.filter(r => next.includes(r)),
      prim = cur[0];
    d.roles[c.id] = !next.length ? ['free'] : next.includes(prim) ? [prim, ...ord.filter(r => r !== prim)] : ord;
  },
};

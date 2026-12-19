/* バボカ!!BREAK 対戦シミュレーター — 06-records.js
 * 対戦記録：登録・履歴・集計（環境別／デッキ別／対戦相手別）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== 対戦記録 ========== */
/* 保存はデッキと同じく、ほかの画面で増えた記録を消さない（この画面で消した記録＝recGone だけは戻さない） */
const recGone = new Set();
const loadRecs = () => (store.get('vbsim.recs', []) || []).map(normRec).filter(Boolean);
let RECS = store.get('vbsim.recs', []),
  recEdit = null;
const saveRecs = () => {
  const mine = new Set(RECS.map(r => r.id));
  for (const r of loadRecs()) if (!mine.has(r.id) && !recGone.has(r.id)) RECS.push(r);
  store.set('vbsim.recs', RECS);
};
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function normRec(o) {
  if (!o || !o.id) return null;
  return {
    id: String(o.id),
    t: +o.t || 0,
    date: String(o.date || ''),
    deckId: String(o.deckId || ''),
    deckName: String(o.deckName || ''),
    opp: String(o.opp || ''),
    first: o.first == null ? null : !!o.first,
    win: !!o.win,
    name: String(o.name || ''),
    memo: String(o.memo || ''),
    env: String(o.env || ''),
  };
}
const isFirst = r => r.first === true,
  isSecond = r => r.first === false,
  firstLabel = r => (r.first == null ? '先後不明' : r.first ? '先攻' : '後攻');
RECS = RECS.map(normRec).filter(Boolean);
/* 対戦記録は端末だけに保存する（サーバーには送らない） */
function recPut() {}
function recDel() {}
const recDeckName = r => {
  const d = DECKS.find(x => x.id === r.deckId);
  return d ? d.name : r.deckName || '（削除したデッキ）';
};
const radio = n => {
  const e = document.querySelector(`[name=${n}]:checked`);
  return e ? e.value : '';
};
function st(arr) {
  const n = arr.length,
    w = arr.filter(r => r.win).length;
  return { n, w, l: n - w, rate: n ? Math.round((w / n) * 100) + '%' : '－' };
}
const wl = s => (s.n ? `${s.w}-${s.l}` : '－');
let showFirst = true;
/* ---------- 集計タブ（見出しをタップで並べ替え） ---------- */
let recTab = 'rec',
  oppBy = 'deck',
  histMax = 50;
const recSort = { key: 'n', dir: -1 };
const AGG = {
  env: { label: '環境', key: r => r.env },
  deck: { label: '自分のデッキ', key: r => recDeckName(r) },
  oppdeck: { label: '相手のデッキ', key: r => r.opp },
  oppname: { label: '対戦相手', key: r => r.name },
};
function aggRows(L, key) {
  const m = new Map();
  for (const r of L) {
    const k = key(r) || '（未入力）';
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  const pct = x => (x.n ? x.w / x.n : -1);
  return [...m.entries()].map(([k, a]) => {
    const t = st(a),
      f = st(a.filter(isFirst)),
      g = st(a.filter(isSecond));
    return { k, t, f, g, n: t.n, w: t.w, l: t.l, rate: pct(t), fr: pct(f), gr: pct(g) };
  });
}
/* 集計表の絞り込み（名前・試合数・勝率） */
function aggFilter(rows) {
  const q = $('#rfq').value.trim().toLowerCase(),
    n = $('#rfn').value === '' ? null : +$('#rfn').value,
    r0 = $('#rfr0').value === '' ? null : +$('#rfr0').value / 100,
    r1 = $('#rfr1').value === '' ? null : +$('#rfr1').value / 100;
  return rows.filter(
    r =>
      (!q || String(r.k).toLowerCase().includes(q)) &&
      (n == null || r.n >= n) &&
      (r0 == null || r.rate >= r0) &&
      (r1 == null || (r.rate >= 0 && r.rate <= r1)),
  );
}
function aggTable(L, kind) {
  const def = AGG[kind],
    all = aggRows(L, def.key),
    rows = aggFilter(all),
    { key, dir } = recSort;
  rows.sort((a, b) => {
    const x = a[key],
      y = b[key];
    const nx = parseFloat(x),
      ny = parseFloat(y);
    const c =
      key !== 'k'
        ? x - y
        : !isNaN(nx) && !isNaN(ny) && nx !== ny
          ? nx - ny
          : String(x).localeCompare(String(y), 'ja', { numeric: true });
    return c * dir || b.n - a.n || String(a.k).localeCompare(String(b.k), 'ja');
  });
  const max = Math.max(1, ...rows.map(r => r.n));
  const th = (k, t) =>
    `<th class="${key === k ? 'on' : ''}"><button data-rs="${k}">${t}${key === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  return `<p class="mute mb4">${rows.length === all.length ? `${all.length}件` : `${all.length}件中 ${rows.length}件を表示`}</p><div class="tw"><table class="rt"><thead><tr>${th('k', def.label)}${th('n', '試合')}${th('w', '勝')}${th('l', '負')}${th('rate', '勝率')}${showFirst ? th('fr', '先攻') + th('gr', '後攻') : ''}</tr></thead><tbody>${rows
    .map(
      r =>
        `<tr><td>${esc(r.k)}</td><td>${r.n}<span class="rbarw" style="width:${Math.round((r.n / max) * 40)}px"></span></td><td>${r.w}</td><td>${r.l}</td><td><b>${r.t.rate}</b></td>${showFirst ? `<td>${r.f.rate}<br><span class="mute">${wl(r.f)}</span></td><td>${r.g.rate}<br><span class="mute">${wl(r.g)}</span></td>` : ''}</tr>`,
    )
    .join('')}</tbody>${rows.length ? totRow(rows) : ''}</table></div>`;
}
/* 表示している行の合計（絞り込みで隠した行は入れない） */
function totRow(rows) {
  const sum = k => rows.reduce((s, r) => s + r[k], 0);
  const add = k => {
    const n = rows.reduce((s, r) => s + r[k].n, 0),
      w = rows.reduce((s, r) => s + r[k].w, 0);
    return { n, w, l: n - w, rate: n ? Math.round((w / n) * 100) + '%' : '－' };
  };
  const n = sum('n'),
    w = sum('w'),
    f = add('f'),
    g = add('g');
  return `<tfoot><tr class="rtot"><td>合計（表示中 ${rows.length}件）</td><td>${n}</td><td>${w}</td><td>${n - w}</td><td><b>${n ? Math.round((w / n) * 100) + '%' : '－'}</b></td>${showFirst ? `<td>${f.rate}<br><span class="mute">${wl(f)}</span></td><td>${g.rate}<br><span class="mute">${wl(g)}</span></td>` : ''}</tr></tfoot>`;
}
function renderRecs() {
  const dv = $('#rdeck').value || store.get('vbsim.lastRecDeck', '');
  /* アプリのデッキ＋記録の中にだけあるデッキ（Excelから取り込んだものなど） */
  const recOnly = new Map();
  for (const r of RECS)
    if (!DECKS.some(d => d.id === r.deckId) && r.deckId) recOnly.set(r.deckId, recDeckName(r));
  $('#rdeck').innerHTML =
    DECKS.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('') +
    (recOnly.size
      ? `<optgroup label="記録だけのデッキ">${[...recOnly].map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('')}</optgroup>`
      : '');
  if (DECKS.some(d => d.id === dv) || recOnly.has(dv)) $('#rdeck').value = dv;
  if (!$('#renv').value && !recEdit) $('#renv').value = store.get('vbsim.lastEnv', '');
  if (!$('#rdate').value) $('#rdate').value = today();
  const uniq = a => [...new Set(a.filter(Boolean))].sort();
  $('#roppl').innerHTML = uniq(RECS.map(r => r.opp))
    .map(x => `<option value="${esc(x)}">`)
    .join('');
  $('#rnamel').innerHTML = uniq(RECS.map(r => r.name))
    .map(x => `<option value="${esc(x)}">`)
    .join('');
  const envs = uniq(RECS.map(r => r.env));
  $('#renvl').innerHTML = envs.map(x => `<option value="${esc(x)}">`).join('');
  const ev = $('#rfe').value;
  $('#rfe').innerHTML =
    '<option value="">すべての環境</option>' +
    envs.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
  $('#rfe').value = envs.includes(ev) ? ev : '';
  const fv = $('#rf').value,
    ids = new Map(DECKS.map(d => [d.id, d.name]));
  for (const r of RECS) if (!ids.has(r.deckId)) ids.set(r.deckId, recDeckName(r));
  $('#rf').innerHTML =
    '<option value="">すべてのデッキ</option>' +
    [...ids].map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('');
  $('#rf').value = ids.has(fv) ? fv : '';
  const f = $('#rf').value,
    fe = $('#rfe').value,
    L = RECS.filter(r => (!f || r.deckId === f) && (!fe || r.env === fe)).sort(
      (a, b) => (b.date || '').localeCompare(a.date || '') || b.t - a.t,
    );
  document
    .querySelectorAll('#rtabs [data-rt]')
    .forEach(b => b.classList.toggle('on', b.dataset.rt === recTab));
  $('#rrec').hidden = recTab !== 'rec';
  $('#ragg').hidden = recTab === 'rec';
  if (!L.length) {
    $('#rsum').innerHTML = '<p class="mute">条件に合う記録がありません。</p>';
    $('#raggb').innerHTML = '<p class="mute">条件に合う記録がありません。</p>';
    $('#rhist').innerHTML = '';
    $('#rhn').textContent = '';
    return;
  }
  const s = st(L),
    a = st(L.filter(isFirst)),
    b = st(L.filter(isSecond));
  showFirst = a.n + b.n > 0;
  const tiles = `<div class="tiles cols2"><div><i>試合</i><b>${s.n}</b></div><div><i>勝率</i><b>${s.rate}</b></div>${showFirst ? `<div><i>先攻勝率</i><b>${a.rate}</b></div><div><i>後攻勝率</i><b>${b.rate}</b></div>` : ''}</div>
<p class="mute" style="margin:-6px 0 10px">${s.w}勝${s.l}敗${showFirst ? ` ・ 先攻 ${wl(a)} ・ 後攻 ${wl(b)}` : ''}</p>`;
  if (recTab !== 'rec') {
    const kind = recTab === 'opp' ? (oppBy === 'deck' ? 'oppdeck' : 'oppname') : recTab;
    $('#raggb').innerHTML =
      tiles +
      (recTab === 'opp'
        ? `<div class="rseg"><button data-ob="deck" class="${oppBy === 'deck' ? 'on' : ''}">相手のデッキ</button><button data-ob="name" class="${oppBy === 'name' ? 'on' : ''}">対戦相手の名前</button></div>`
        : '') +
      aggTable(L, kind);
    return;
  }
  $('#rsum').innerHTML = tiles;
  $('#rhn').textContent = L.length > histMax ? `新しい順に${histMax}件 / 全${L.length}件` : `全${L.length}件`;
  $('#rhist').innerHTML =
    L.slice(0, histMax)
      .map(
        r =>
          `<div class="ri"><span class="wl${r.win ? '' : ' l'}">${r.win ? '勝' : '負'}</span><div><div><b>${esc(recDeckName(r))}</b> vs <b>${esc(r.opp)}</b></div><div class="m">${esc(r.date)}${r.env ? ' ・ ' + esc(r.env) : ''} ・ ${firstLabel(r)}${r.name ? ' ・ ' + esc(r.name) : ''}${r.memo ? ' ・ ' + esc(r.memo) : ''}</div></div><div class="row"><button data-redit="${esc(r.id)}">編集</button><button class="ng" data-rdel="${esc(r.id)}">削除</button></div></div>`,
      )
      .join('') + (L.length > histMax ? `<button class="w100" id="rmore">もっと見る</button>` : '');
}
let rfT;
$('#rflt').addEventListener('input', () => {
  clearTimeout(rfT);
  rfT = setTimeout(renderRecs, 200);
});
$('#rfclr').addEventListener('click', () => {
  ['#rfq', '#rfn', '#rfr0', '#rfr1'].forEach(x => ($(x).value = ''));
  renderRecs();
});
$('#rtabs').addEventListener('click', e => {
  const b = e.target.closest('[data-rt]');
  if (!b) return;
  recTab = b.dataset.rt;
  recSort.key = 'n';
  recSort.dir = -1;
  renderRecs();
});
$('#ragg').addEventListener('click', e => {
  const h = e.target.closest('[data-rs]'),
    o = e.target.closest('[data-ob]');
  if (h) {
    const k = h.dataset.rs;
    if (recSort.key === k) recSort.dir *= -1;
    else {
      recSort.key = k;
      recSort.dir = k === 'k' ? 1 : -1;
    }
  }
  if (o) oppBy = o.dataset.ob;
  if (h || o) renderRecs();
});
function recReset() {
  recEdit = null;
  ['#ropp', '#rname', '#rmemo'].forEach(s => ($(s).value = ''));
  $('#renv').value = store.get('vbsim.lastEnv', '');
  document.querySelectorAll('[name=rfirst],[name=rwin]').forEach(e => (e.checked = false));
  $('#rtitle').textContent = '記録する';
  $('#rsave').textContent = '記録する';
  $('#rcancel').hidden = true;
  $('#rerr').textContent = '';
}
$('#rsave').addEventListener('click', () => {
  const sel = $('#rdeck'),
    d =
      DECKS.find(x => x.id === sel.value) ||
      (sel.value ? { id: sel.value, name: sel.selectedOptions[0]?.textContent || '' } : null),
    opp = $('#ropp').value.trim(),
    fi = radio('rfirst'),
    wi = radio('rwin');
  const miss = [!d && '自分のデッキ', !opp && '相手のデッキ', !fi && '先攻/後攻', !wi && '結果'].filter(
    Boolean,
  );
  if (miss.length) {
    $('#rerr').textContent = miss.join('・') + 'を入れてください';
    return;
  }
  const old = recEdit && RECS.find(r => r.id === recEdit);
  const r = {
    id: old ? old.id : 'r' + Date.now() + Math.random().toString(36).slice(2, 6),
    t: old ? old.t : Date.now(),
    date: $('#rdate').value || today(),
    deckId: d.id,
    deckName: d.name,
    opp,
    first: fi === 'x' ? null : fi === '1',
    win: wi === '1',
    name: $('#rname').value.trim(),
    memo: $('#rmemo').value.trim(),
    env: $('#renv').value.trim(),
  };
  if (r.env) store.set('vbsim.lastEnv', r.env);
  if (old) RECS[RECS.indexOf(old)] = r;
  else RECS.push(r);
  store.set('vbsim.lastRecDeck', d.id);
  saveRecs();
  recPut(r);
  toast(old ? '記録を更新しました' : '記録しました');
  recReset();
  renderRecs();
});
$('#rcancel').addEventListener('click', recReset);
$('#rf').addEventListener('change', renderRecs);
$('#rfe').addEventListener('change', renderRecs);
$('#rhist').addEventListener('click', e => {
  if (e.target.id === 'rmore') {
    histMax += 100;
    renderRecs();
    return;
  }
  const ed = e.target.closest('[data-redit]'),
    dl = e.target.closest('[data-rdel]');
  if (ed) {
    const r = RECS.find(x => x.id === ed.dataset.redit);
    if (!r) return;
    recEdit = r.id;
    if ([...$('#rdeck').options].some(o => o.value === r.deckId)) $('#rdeck').value = r.deckId;
    $('#renv').value = r.env;
    $('#ropp').value = r.opp;
    $('#rname').value = r.name;
    $('#rmemo').value = r.memo;
    $('#rdate').value = r.date;
    document.querySelector(`[name=rfirst][value="${r.first == null ? 'x' : r.first ? 1 : 0}"]`).checked =
      true;
    document.querySelector(`[name=rwin][value="${r.win ? 1 : 0}"]`).checked = true;
    $('#rtitle').textContent = '記録を編集';
    $('#rsave').textContent = '更新する';
    $('#rcancel').hidden = false;
    recTab = 'rec';
    $('#rtitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (dl) {
    const r = RECS.find(x => x.id === dl.dataset.rdel);
    if (r)
      confirmDlg(`${r.date} の「${recDeckName(r)} vs ${r.opp}」の記録を削除しますか？`, () => {
        RECS = RECS.filter(x => x !== r);
        recGone.add(r.id);
        saveRecs();
        recDel(r.id);
        if (recEdit === r.id) recReset();
        renderRecs();
      });
  }
});

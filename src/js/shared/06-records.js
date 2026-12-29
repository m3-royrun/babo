/* バボカ!!BREAK 対戦シミュレーター — 06-records.js
 * 対戦記録：「登録」と「閲覧」。閲覧は、1つの画面で絞り込み（REC_F。項目ごとにいくつでも選べる）と、まとめ方（1試合ずつ／AGG の○○ごと）を選ぶ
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
/* 登録・編集・削除を、アカウントへの保存（16r-merge.js の recPut・recDel）に知らせる。管理者用のバボカには無い
   ここに同じ名前の空の関数を置かない（あとから読まれるので、本物を消してしまう） */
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
/* ---------- 閲覧：絞り込みと、まとめ方 ---------- */
let recTab = 'rec', /* rec … 登録 / view … 閲覧 */
  recBy = 'list', /* list … 1試合ずつ / ほかは AGG のどれか */
  histMax = 50;
const recSort = { key: 'n', dir: -1 };
const REC_NONE = '（未入力）';
const AGG = {
  deck: { label: '使用デッキ', key: r => recDeckName(r) },
  oppdeck: { label: '相手のデッキ', key: r => r.opp },
  pair: { label: '使用デッキ vs 相手のデッキ', key: r => `${recDeckName(r)} vs ${r.opp || REC_NONE}` },
  oppname: { label: '相手の名前', key: r => r.name },
  env: { label: '環境', key: r => r.env },
};
/* 環境の欄がないゲーム（オートリカ）では、環境の項目も出さない */
const recEnv = () => !$('#renv').closest('label').hidden;
/* 絞り込みの項目：[名前, 記録から取り出す値]。同じ項目の中は「どれか」、ちがう項目どうしは「すべて」に合うもの */
const REC_F = {
  deck: ['使用デッキ', r => recDeckName(r)],
  opp: ['相手のデッキ', r => r.opp],
  name: ['相手の名前', r => r.name],
  win: ['勝敗', r => (r.win ? '勝ち' : '負け')],
  first: ['先攻 / 後攻', r => firstLabel(r)],
  env: ['環境', r => r.env],
};
/* まとめた行の試合数・勝率での絞り込み：[見出し, 値, 選ぶ範囲（[見出し, 何から, 何まで]）]。範囲のない cnt（試合回数）は、バーで「○回以上」（recF.cnt … 数。0なら全部） */
const REC_G = {
  cnt: ['試合回数', r => r.n],
  rate: ['勝率', r => Math.round(r.rate * 100), [['0〜39%', 0, 39], ['40〜59%', 40, 59], ['60〜79%', 60, 79], ['80〜100%', 80, 100]]],
};
const recF = {}; /* いま選んでいるもの { 項目: [値, …] }（アプリを閉じると元に戻る） */
const recVal = (k, r) => REC_F[k][1](r) || REC_NONE;
const recKey = () => (AGG[recBy] || AGG.pair).key; /* 1試合ずつの時の試合回数・勝率は、同じ組み合わせで数える */
/* 絞り込んだ記録。skip … その項目だけは効かせない（選択肢の件数を数える時） */
function recPick(skip) {
  const L = RECS.filter(r => Object.keys(REC_F).every(k => k === skip || !recF[k] || recF[k].includes(recVal(k, r)))),
    G = Object.keys(REC_G).filter(k => k !== skip && recF[k]);
  if (!G.length) return L;
  const key = recKey(),
    ok = new Set(aggRows(L, key).filter(x => G.every(k => recBand(k, x, recF[k]))).map(x => x.k));
  return L.filter(r => ok.has(key(r) || REC_NONE));
}
const recBand = (k, x, names) => (k === 'cnt' ? x.n >= names : recBandIn(k, x, names)),
  recBandIn = (k, x, names) => REC_G[k][2].some(([n, a, b]) => names.includes(n) && REC_G[k][1](x) >= a && REC_G[k][1](x) <= b);
/* 絞り込みの選択肢：[値, 件数] */
function recOpts(k) {
  const L = recPick(k);
  if (REC_G[k]) {
    const rows = aggRows(L, recKey());
    return REC_G[k][2].map(([n]) => [n, rows.filter(x => recBand(k, x, [n])).length]);
  }
  const m = new Map(RECS.map(r => [recVal(k, r), 0]));
  for (const r of L) m.set(recVal(k, r), m.get(recVal(k, r)) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'ja', { numeric: true }));
}
/* 件数のうしろに付ける言葉と、何ごとに数えるかの説明（試合回数・勝率） */
const recUnit = k => (REC_G[k] ? (recBy === 'list' ? '組' : '件') : '試合'),
  recNote = k => (REC_G[k] ? (recBy === 'list' ? '同じデッキの組み合わせ（使用デッキ vs 相手のデッキ）で数えます。' : `「${AGG[recBy].label}ごと」で数えます。`) : '');
/* 試合回数：バーで「○回以上」を選ぶ（0〜いちばん多い回数） */
function recCntDlg() {
  const N = aggRows(recPick('cnt'), recKey()).map(x => x.n),
    max = Math.max(0, ...N),
    now = Math.min(recF.cnt || 0, max);
  openDlg(
    `<h3>試合回数</h3><p class="mute m0 fs13">${esc(recNote('cnt'))}</p><label class="spd"><span><output id="rcv" for="rcn"></output><small class="mute" id="rch"></small></span><span class="rcr"><button type="button" data-rc="-1" aria-label="1回へらす">−</button><input type="range" id="rcn" min="0" max="${max}" step="1" value="${now}" aria-label="試合回数"${max ? '' : ' disabled'}><button type="button" data-rc="1" aria-label="1回ふやす">＋</button></span><span class="mute fs13"><i>0回</i><i>${max}回</i></span></label>
<div class="row"><button class="hot f1" value="ok">決定</button><button value="x">やめる</button></div>`,
    v => {
      if (v !== 'ok') return;
      if (+$('#rcn').value) recF.cnt = +$('#rcn').value;
      else delete recF.cnt;
      histMax = 50;
      renderRecs();
    },
  );
  const bar = $('#rcn'),
    draw = () => {
      const v = +bar.value;
      $('#rcv').textContent = v ? `${v}回以上` : 'すべて（0回以上）';
      $('#rch').textContent = N.filter(n => n >= v).length + recUnit('cnt');
      bar.setAttribute('aria-valuetext', `${v}回以上`);
      dlgf.querySelector('[data-rc="-1"]').disabled = v <= 0;
      dlgf.querySelector('[data-rc="1"]').disabled = v >= max;
    };
  bar.oninput = draw;
  dlgf.querySelectorAll('[data-rc]').forEach(
    b =>
      (b.onclick = e => {
        e.preventDefault();
        bar.value = +bar.value + +b.dataset.rc;
        draw();
      }),
  );
  draw();
}
/* 選ぶ画面：いくつでもチェックできる */
function recFltDlg(k) {
  if (k === 'cnt') return recCntDlg();
  const O = recOpts(k),
    on = recF[k] || [],
    unit = recUnit(k),
    note = recNote(k);
  openDlg(
    `<h3>${esc((REC_F[k] || REC_G[k])[0])}</h3><p class="mute m0 fs13">いくつでも選べます。何も選ばなければ、すべて出ます。${esc(note)}</p>${O.length > 8 ? '<input type="search" id="rpq" maxlength="60" placeholder="名前で探す" autocomplete="off">' : ''}
<div class="rpick2">${O.map(([v, n]) => `<label><input type="checkbox" value="${esc(v)}"${on.includes(v) ? ' checked' : ''}><span>${esc(v)}</span><small class="mute">${n}${unit}</small></label>`).join('')}</div>
<div class="row"><button class="hot f1" value="ok">決定</button><button type="button" id="rpclr">全部はずす</button><button value="x">やめる</button></div>`,
    v => {
      if (v !== 'ok') return;
      const S = boxes.filter(b => b.checked).map(b => b.value);
      if (S.length) recF[k] = S;
      else delete recF[k];
      histMax = 50;
      renderRecs();
    },
  );
  const boxes = [...document.querySelectorAll('.rpick2 input')];
  $('#rpclr').onclick = () => boxes.forEach(b => (b.checked = false));
  if ($('#rpq'))
    $('#rpq').oninput = e => {
      const q = e.target.value.trim().toLowerCase();
      boxes.forEach(b => (b.parentElement.hidden = !b.value.toLowerCase().includes(q)));
    };
}
function aggRows(L, key) {
  const m = new Map();
  for (const r of L) {
    const k = key(r) || REC_NONE;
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
function aggTable(L, kind) {
  const def = AGG[kind],
    rows = aggRows(L, def.key),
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
  return `<p class="mute mb4">${rows.length}件</p><div class="tw"><table class="rt"><thead><tr>${th('k', def.label)}${th('n', '試合')}${th('w', '勝')}${th('l', '負')}${th('rate', '勝率')}${showFirst ? th('fr', '先攻') + th('gr', '後攻') : ''}</tr></thead><tbody>${rows
    .map(
      r =>
        `<tr><td>${esc(r.k)}</td><td>${r.n}<span class="rbarw" style="width:${Math.round((r.n / max) * 40)}px"></span></td><td>${r.w}</td><td>${r.l}</td><td><b>${r.t.rate}</b></td>${showFirst ? `<td>${r.f.rate}<br><span class="mute">${wl(r.f)}</span></td><td>${r.g.rate}<br><span class="mute">${wl(r.g)}</span></td>` : ''}</tr>`,
    )
    .join('')}</tbody>${rows.length ? totRow(rows) : ''}</table></div>`;
}
/* 表示している行の合計 */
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
  return `<tfoot><tr class="rtot"><td>合計（${rows.length}件）</td><td>${n}</td><td>${w}</td><td>${n - w}</td><td><b>${n ? Math.round((w / n) * 100) + '%' : '－'}</b></td>${showFirst ? `<td>${f.rate}<br><span class="mute">${wl(f)}</span></td><td>${g.rate}<br><span class="mute">${wl(g)}</span></td>` : ''}</tr></tfoot>`;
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
  /* 入力の候補：よく使うものから（recSuggest が出す） */
  const uniq = a => {
    const m = new Map();
    for (const x of a) if (x) m.set(x, (m.get(x) || 0) + 1);
    return [...m].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0], 'ja')).map(x => x[0]);
  };
  $('#roppl').innerHTML = uniq(RECS.map(r => r.opp))
    .map(x => `<option value="${esc(x)}">`)
    .join('');
  $('#rnamel').innerHTML = uniq(RECS.map(r => r.name))
    .map(x => `<option value="${esc(x)}">`)
    .join('');
  const envs = uniq(RECS.map(r => r.env));
  $('#renvl').innerHTML = envs.map(x => `<option value="${esc(x)}">`).join('');
  document
    .querySelectorAll('#rtabs [data-rt]')
    .forEach(b => {
      b.classList.toggle('on', b.dataset.rt === recTab);
      b.setAttribute('aria-selected', b.dataset.rt === recTab);
    });
  $('#rrec').hidden = recTab !== 'rec';
  $('#rview').hidden = recTab === 'rec';
  if (recTab !== 'rec') renderRecView();
}
/* 「閲覧」：絞り込みの箱 → まとめ方 → 勝率 → 1試合ずつの一覧か、まとめた表 */
function renderRecView() {
  const el = $('#rview');
  if (!RECS.length) {
    el.innerHTML = '<div class="box"><p class="mute m0">まだ記録がありません。「登録」から残せます。</p></div>';
    return;
  }
  /* 消えてなくなった値は、選ばれていないことにする */
  for (const k of Object.keys(REC_F))
    if (recF[k]) {
      const V = new Set(RECS.map(r => recVal(k, r)));
      recF[k] = recF[k].filter(v => V.has(v));
      if (!recF[k].length) delete recF[k];
    }
  const env = recEnv(),
    btn = (k, name) => {
      const v = recF[k];
      return `<button type="button" class="rfb${v ? ' on' : ''}" data-rfk="${k}"><i>${esc(name)}</i><b>${!v ? 'すべて' : k === 'cnt' ? `${v}回以上` : esc(v[0]) + (v.length > 1 ? ` ほか${v.length - 1}` : '')}</b></button>`;
    },
    L = recPick().sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.t - a.t),
    s = st(L),
    a = st(L.filter(isFirst)),
    b = st(L.filter(isSecond));
  showFirst = a.n + b.n > 0;
  el.innerHTML = `<div class="rfs">${[...Object.entries(REC_F), ...Object.entries(REC_G)].filter(([k]) => k !== 'env' || env).map(([k, [n]]) => btn(k, n)).join('')}</div>
<div class="row mb10"><label class="row grow fs14 mute-c"><span class="nowrap">まとめ方</span><select id="rby"><option value="list">1試合ずつ</option>${Object.entries(AGG).filter(([k]) => k !== 'env' || env).map(([k, x]) => `<option value="${k}">${esc(x.label)}ごと</option>`).join('')}</select></label>${Object.keys(recF).length ? '<button type="button" class="ng" id="rfclr">絞り込みをやめる</button>' : ''}</div>
<div class="box">${
    L.length
      ? `<div class="tiles cols2"><div><i>試合</i><b>${s.n}</b></div><div><i>勝率</i><b>${s.rate}</b></div>${showFirst ? `<div><i>先攻勝率</i><b>${a.rate}</b></div><div><i>後攻勝率</i><b>${b.rate}</b></div>` : ''}</div>
<p class="mute" style="margin:-6px 0 10px">${s.w}勝${s.l}敗${showFirst ? ` ・ 先攻 ${wl(a)} ・ 後攻 ${wl(b)}` : ''}</p>${recBy === 'list' ? '<div class="rh" id="rhist"></div>' : aggTable(L, recBy)}`
      : '<p class="mute m0">条件に合う記録がありません。</p>'
  }</div>`;
  $('#rby').value = recBy;
  if (L.length && recBy === 'list') endless($('#rhist'), L, histMax, 50, recRow, n => (histMax = n));
}
/* 1件は2行だけ（たくさん見えるように）。入りきらない文字は「…」にして、押すと全部出す */
const recRow = r =>
  `<div class="ri" data-ri="${esc(r.id)}" role="button" tabindex="0"><span class="wl${r.win ? '' : ' l'}">${r.win ? '勝' : '負'}</span><div class="r1"><span><b>${esc(recDeckName(r))}</b> vs <b>${esc(r.opp)}</b></span></div><div class="r2"><span>${esc([r.date, firstLabel(r), r.name, r.env, r.memo].filter(Boolean).join('・'))}</span></div><button data-redit="${esc(r.id)}" aria-label="編集">✎</button><button class="ng" data-rdel="${esc(r.id)}" aria-label="削除">✕</button></div>`;
/* 押した1件の中身（対戦記録・プレイ履歴で共用）：[見出し, 文] の並び。空のものは出さない */
const riInfo = L => `<dl class="rinfo">${L.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
/* キーボードでも開ける */
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches?.('[data-ri]')) e.target.click();
});
const recInfo = r =>
  openDlg(`<h3>対戦記録</h3>${riInfo([['勝敗', r.win ? '勝ち' : '負け'], ['使用デッキ', recDeckName(r)], ['相手のデッキ', r.opp], ['相手の名前', r.name], ['先攻 / 後攻', firstLabel(r)], ['日付', r.date], ['環境', r.env], ['メモ', r.memo]])}<button value="x" class="pri">閉じる</button>`);
$('#rtabs').addEventListener('click', e => {
  const b = e.target.closest('[data-rt]');
  if (!b) return;
  recTab = b.dataset.rt;
  renderRecs();
});
$('#rview').addEventListener('change', e => {
  if (e.target.id !== 'rby') return;
  recBy = Object.hasOwn(AGG, e.target.value) ? e.target.value : 'list';
  recSort.key = 'n';
  recSort.dir = -1;
  histMax = 50;
  renderRecs();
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
  if (typeof recPut === 'function') recPut(r);
  toast(old ? '記録を更新しました' : '記録しました');
  if (old) recTab = 'view'; /* 直した時は、元の一覧に戻る */
  recReset();
  renderRecs();
});
/* 入力候補：前に使った言葉を欄の下に出して、タップで入れる。文字を打つと絞り込む（ひらがな・カタカナ、大文字・小文字は区別しない）
   候補の元は <datalist>。端末まかせの候補はスマホで出にくいので、自分で出す */
function recSuggest(inp) {
  const dl = document.getElementById(inp.getAttribute('list')),
    box = document.createElement('div'),
    norm = s => String(s).normalize('NFKC').toLowerCase().replace(/[ぁ-ん]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
  let at = -1;
  inp.removeAttribute('list');
  box.className = 'sug';
  box.id = inp.id + 'sug';
  box.hidden = true;
  box.setAttribute('role', 'listbox');
  inp.setAttribute('role', 'combobox');
  inp.setAttribute('aria-autocomplete', 'list');
  inp.setAttribute('aria-controls', box.id);
  inp.parentElement.classList.add('sugw');
  inp.after(box);
  const hide = () => {
    box.hidden = true;
    at = -1;
    inp.setAttribute('aria-expanded', 'false');
  };
  const show = () => {
    const q = norm(inp.value.trim()),
      hit = [...dl.children].map(o => o.value).filter(v => norm(v).includes(q)),
      L = [...hit.filter(v => norm(v).startsWith(q)), ...hit.filter(v => !norm(v).startsWith(q))].slice(0, 30);
    if (!L.length || (L.length === 1 && L[0] === inp.value)) return hide();
    box.innerHTML = L.map(v => `<div role="option" data-sug="${esc(v)}">${esc(v)}</div>`).join('');
    box.scrollTop = 0;
    box.hidden = false;
    at = -1;
    inp.setAttribute('aria-expanded', 'true');
  };
  const put = v => {
    inp.value = v;
    hide();
  };
  inp.addEventListener('focus', show);
  inp.addEventListener('input', show);
  inp.addEventListener('blur', hide);
  inp.addEventListener('keydown', e => {
    const O = [...box.children];
    if (box.hidden || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + O.length) % O.length;
      O.forEach((o, i) => o.setAttribute('aria-selected', i === at));
      O[at].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && at >= 0) put(O[at].dataset.sug);
    else if (e.key === 'Escape') hide();
    else return;
    e.preventDefault();
  });
  /* 押しても欄から離れないように（離れると、選ぶ前に候補が消える） */
  box.addEventListener('mousedown', e => e.preventDefault());
  box.addEventListener('click', e => {
    e.preventDefault();
    const o = e.target.closest('[data-sug]');
    if (o) put(o.dataset.sug);
  });
}
['#renv', '#ropp', '#rname'].forEach(s => recSuggest($(s)));
$('#rcancel').addEventListener('click', () => {
  recReset();
  recTab = 'view';
  renderRecs();
});
$('#rview').addEventListener('click', e => {
  const fk = e.target.closest('[data-rfk]'),
    h = e.target.closest('[data-rs]');
  if (fk) return recFltDlg(fk.dataset.rfk);
  if (e.target.id === 'rfclr') {
    for (const k of Object.keys(recF)) delete recF[k];
    histMax = 50;
    return renderRecs();
  }
  if (h) {
    const k = h.dataset.rs;
    if (recSort.key === k) recSort.dir *= -1;
    else {
      recSort.key = k;
      recSort.dir = k === 'k' ? 1 : -1;
    }
    return renderRecs();
  }
  const ed = e.target.closest('[data-redit]'),
    dl = e.target.closest('[data-rdel]'),
    ri = !ed && !dl && e.target.closest('[data-ri]');
  if (ri) {
    const r = RECS.find(x => x.id === ri.dataset.ri);
    return void (r && recInfo(r));
  }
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
    renderRecs();
    $('#rtitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (dl) {
    const r = RECS.find(x => x.id === dl.dataset.rdel);
    if (r)
      confirmDlg(`${r.date} の「${recDeckName(r)} vs ${r.opp}」の記録を削除しますか？`, () => {
        RECS = RECS.filter(x => x !== r);
        recGone.add(r.id);
        saveRecs();
        if (typeof recDel === 'function') recDel(r.id);
        if (recEdit === r.id) recReset();
        renderRecs();
      });
  }
});

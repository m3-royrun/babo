/* 共通部品・保存・カード・デッキ・対戦記録 */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(CFG.ns + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(CFG.ns + k, JSON.stringify(v)); return true; } catch { return false; } },
};
const ADMIN = CFG.app === 'horo-admin', HOME = ADMIN ? 'admin' : 'play';
const SK = 'data:' + HORO.uid, GK = 'game:' + HORO.uid;
let S = Object.assign({ decks: [], recs: [], dead: {} }, store.get(SK, {}));
const UI = Object.assign({ v: HOME, mode: 'cpu', d0: 'sd01', d1: 'sd02', n0: '', n1: '', first: '', lv: '1', sp: '1', f: {}, dt: 'a', at: 'list', rf: 'all' }, store.get('ui', {}));
const saveUI = () => store.set('ui', UI);
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }

/* ---- 保存：まずこの端末、つづけてアカウント（horo_saves）。2台の内容は id ごとに新しいほうを残して合わせる ---- */
function merge(a, b) {
  const dead = { ...a.dead, ...b.dead };
  const by = (x, y) => { const m = new Map(); for (const o of [...(Array.isArray(x) ? x : []), ...(Array.isArray(y) ? y : [])]) if (o && typeof o.id === 'string' && !dead[o.id] && (!m.has(o.id) || (o.at || 0) > (m.get(o.id).at || 0))) m.set(o.id, o); return [...m.values()]; };
  return { decks: by(a.decks, b.decks).filter(d => d.cards && typeof d.cards === 'object').sort((x, y) => (y.at || 0) - (x.at || 0)), recs: by(a.recs, b.recs).sort((x, y) => y.t - x.t).slice(0, 500), dead };
}
const canon = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
let syT, syBusy = false, syAgain = false;
const status = t => { $('#st').textContent = t; };
function save() { if (!store.set(SK, S)) toast('この端末に保存できませんでした（空きが足りないかもしれません）'); status('保存中…'); clearTimeout(syT); syT = setTimeout(sync, 1200); }
async function sync() {
  if (syBusy) { syAgain = true; return; } syBusy = true;
  try {
    const got = await SB.rpc('horo_load'), srv = got && merge(got, { dead: {} }), before = canon(S);
    if (got) S = merge(S, got);
    if (!srv || canon(srv) !== canon(merge(S, { dead: {} }))) await SB.rpc('horo_save', { p_data: S });
    store.set(SK, S); status('デッキと記録はアカウントに保存ずみ');
    if (canon(S) !== before) calm();
  } catch (e) { status(e?.code === 'offline' ? 'オフライン（つながったら保存します）' : 'アカウントに保存できていません。あとでもう一度試します'); if (e?.status === 401) HORO.logout(); }
  syBusy = false; if (syAgain) { syAgain = false; sync(); }
}
/* 裏で中身が変わったとき：遊んでいる・入力している・ダイアログが開いている間は描き直さない */
function calm() { if (!document.body.classList.contains('play') && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select')) show(); }

const KIND = { H: 'ホロビト', W: 'ワザ' };
const raceN = r => (r ? r + (RACES[r]?.[0] ? '・' + RACES[r][0] : '') : '');
function cardH(d, o = {}) {
  const pw = o.pw ?? d.pow, im = IMG[d.id];
  return `<${o.tag || 'button'} data-cid="${esc(d.id)}" class="cd ${esc(d.c)} ${esc(d.k)} ${im ? 'im' : ''} ${o.cls || ''}" ${o.attr || ''} ${o.tag ? '' : 'type="button"'} aria-label="${esc(d.n)} コスト${d.cost} パワー${pw}">${im ? `<img src="${im}" alt="">` : ''}<span class="m">${d.k === 'W' ? '技' : esc(RACES[d.r]?.[1] || '妖')}</span><span class="co">${d.cost}</span>${d.b ? '<span class="bs">+</span>' : ''}<span class="nm">${esc(d.n)}</span><span class="pw ${pw > d.pow ? 'up' : ''}">${d.k === 'W' ? '+' : ''}${pw}</span></${o.tag || 'button'}>`;
}
function detail(d, extra = '') {
  const fx = descFx(d), m = ENT[d.id], ms = m ? [['レアリティ', m.rar], ['収録', m.set], ['イラスト', m.il]].filter(([, v]) => v?.length).map(([k, v]) => `${k}：${esc(v.join('、'))}`).join('<br>') : '';
  return `<div class="det">${cardH(d, { tag: 'div' })}<div><b style="font-size:20px;line-height:1.3">${esc(d.n)}</b><div class="mute">${esc(d.id)}　${COLN[d.c] || ''}・${KIND[d.k]}${d.r ? '・' + esc(raceN(d.r)) : ''}</div>
<div>コスト${d.cost}　パワー${d.k === 'W' ? '+' : ''}${d.pow}${d.b ? '　ブースト（1コスト）+2000' : ''}</div>${fx.length ? `<ul>${fx.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="mute">効果なし</p>'}<div class="mute">${TRN[d.tr] ? TRN[d.tr] + 'トリガー' : 'トリガーなし'}${d.tr === 'E' ? '：無料で出せる' : d.tr === 'O' ? '：無料でオーバービートできる' : d.tr === 'D' ? '：墓地に置いて3枚引ける' : d.tr === 'L' ? '：手札に加えて1枚引く。ハートが1枚以下なら無料でオーバービートできる' : ''}</div>${ENT[d.id]?.miss?.length ? '<div style="color:var(--hot);font-size:14px">まだ対戦で働かない効果があるかもしれません（管理者用で確認）</div>' : ''}${ms ? `<div class="mute" style="margin-top:8px">${ms}</div>` : ''}</div></div>${extra}`;
}
function dlg(html) { const d = $('#dlg'); d.innerHTML = html + (html.includes('data-x') ? '' : '<div class="row" style="justify-content:flex-end;margin-top:14px"><button data-x>閉じる</button></div>'); if (!d.open) d.showModal(); d.scrollTop = 0; return d; }
function sure(text, yes, fn) { const d = dlg(`<p>${esc(text)}</p><div class="row"><button class="hot" id="sureok">${esc(yes)}</button><button data-x>やめる</button></div>`); d.querySelector('#sureok').onclick = () => { d.close(); fn(); }; }

function filterBar() {
  const f = UI.f, sel = (k, l, o) => `<select data-f="${k}" id="f-${k}" aria-label="${l}"><option value="">${l}</option>${o.map(([v, t]) => `<option value="${esc(v)}" ${f[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  return `<div class="fil"><input data-f="q" id="f-q" type="search" maxlength="40" placeholder="名前・効果でさがす" value="${esc(f.q || '')}">${sel('c', '色', Object.entries(COLN))}${sel('k', '種類', Object.entries(KIND))}${sel('cost', 'コスト', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [String(n), n + 'コスト']))}${sel('r', '種族', Object.keys(RACES).map(r => [r, raceN(r)]))}${sel('tr', 'トリガー', Object.entries(TRN))}${sel('b', 'ブースト', [['1', 'あり'], ['0', 'なし']])}${SETS().length ? sel('set', '収録', SETS().map(s => [s, s])) : ''}<button class="ng" data-a="fclr">条件をクリア</button></div>`;
}
const SETS = () => [...new Set(Object.values(ENT).flatMap(m => m.set || []))].sort();
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[ぁ-ん]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
function filtered() {
  const f = UI.f, q = norm(f.q || '').split(/\s+/).filter(Boolean);
  return LIST.filter(d => ['c', 'k', 'r', 'tr'].every(k => !f[k] || d[k] === f[k]) && (!f.cost || d.cost === +f.cost) && (!f.b || d.b === +f.b) && (!f.set || ENT[d.id]?.set?.includes(f.set)) && (!q.length || (t => q.every(w => t.includes(w)))(norm([d.id, d.n, raceN(d.r), ENT[d.id]?.kana || '', ...(ENT[d.id]?.il || []), ...descFx(d)].join(' ')))));
}
const poolH = deck => { const L = filtered(); return `<p class="mute">${L.length}種類</p><div class="grid" id="pool">${L.map(d => `<div>${deck?.cards[d.id] ? `<span class="cnt">${deck.cards[d.id]}</span>` : ''}${cardH(d, { attr: `data-card="${esc(d.id)}"` })}</div>`).join('')}</div>`; };

/* ---- デッキ ---- */
const allDecks = () => [...S.decks, ...PRESETS.map(p => ({ ...p, pre: true }))];
const deckOf = id => allDecks().find(d => d.id === id) || allDecks()[0];
const deckN = d => Object.values(d.cards).reduce((a, b) => a + b, 0);
function deckErr(d) {
  const e = [], n = deckN(d), nm = {}; if (n !== 50) e.push(`${n}枚です（ちょうど50枚にしてください）`);
  for (const [id, k] of Object.entries(d.cards)) { if (!DB[id]) { e.push(`カード ${id} が見つかりません`); continue; } nm[DB[id].n] = (nm[DB[id].n] || 0) + k; }
  for (const [k, v] of Object.entries(nm)) if (v > 4) e.push(`《${k}》は4枚までです`);
  return e;
}
const deckCode = d => Object.entries(d.cards).sort().map(([a, b]) => `${a}*${b}`).join(' ');
const newDeck = (n, cards = {}) => { const d = { id: uid(), n, cards: { ...cards }, at: Date.now() }; S.decks.unshift(d); save(); return d; };
const deckRow = id => Object.entries(id.cards).filter(([i]) => DB[i]).sort(([a], [b]) => (DB[a].k > DB[b].k) - (DB[a].k < DB[b].k) || DB[a].cost - DB[b].cost || (a < b ? -1 : 1));
function deckInfo(d) {
  const rows = deckRow(d), cv = Array(10).fill(0), col = {}; let bo = 0, wz = 0;
  for (const [i, n] of rows) { cv[Math.min(10, Math.max(1, DB[i].cost)) - 1] += n; col[DB[i].c] = (col[DB[i].c] || 0) + n; if (DB[i].b) bo += n; if (DB[i].k === 'W') wz += n; }
  const mx = Math.max(...cv, 1), e = deckErr(d);
  return `<div class="row"><span class="big">${deckN(d)}<span style="font-size:20px"> / 50枚</span></span><span class="mute">${Object.entries(col).map(([c, n]) => COLN[c] + n).join('・')}　ワザ${wz}・ブースト${bo}</span></div>${e.length ? `<p style="color:var(--hot);margin:6px 0">${e.map(esc).join('<br>')}</p>` : '<p style="color:var(--ok);margin:6px 0">対戦に使えます</p>'}
<div class="curve" aria-label="コストごとの枚数">${cv.map((n, i) => `<div>${n || ''}<i style="height:${(n / mx) * 46}px"></i>${i + 1}</div>`).join('')}</div>`;
}
const deckList = d => deckRow(d).map(([i, n]) => `<div class="dl"><span class="dot ${DB[i].c}">${DB[i].cost}</span><button class="g" data-info="${esc(i)}">${esc(DB[i].n)}</button>${d.pre ? `<b>${n}枚</b>` : `<button data-dec="${esc(i)}" aria-label="1枚へらす">−</button><b>${n}</b><button data-inc="${esc(i)}" aria-label="1枚ふやす">＋</button>`}</div>`).join('') || '<p class="mute">カードをタップすると入ります。</p>';
function addCard(id, k) {
  const d = S.decks.find(x => x.id === UI.ed); if (!d) return;
  const same = Object.entries(d.cards).reduce((t, [i, n]) => t + (DB[i]?.n === DB[id]?.n ? n : 0), 0);
  if (k > 0 && same >= 4) return toast('同じ名前のカードは4枚までです');
  const n = (d.cards[id] || 0) + k; if (n > 0) d.cards[id] = n; else delete d.cards[id];
  d.at = Date.now(); save();
  $('#dinfo').innerHTML = deckInfo(d); $('#dlist').innerHTML = deckList(d);
  const p = $(`#pool [data-card="${CSS.escape(id)}"]`)?.parentElement; if (p) { p.querySelector('.cnt')?.remove(); if (n > 0) p.insertAdjacentHTML('afterbegin', `<span class="cnt">${n}</span>`); }
  $('#dktn').textContent = `デッキの中身（${deckN(d)}）`;
}

/* ---- 画面 ---- */
const VIEWS = {
  cards: () => `<h2>カード</h2>${filterBar()}<div id="poolw">${poolH()}</div>`,
  decks() {
    const d = UI.ed && deckOf(UI.ed);
    if (!d || d.id !== UI.ed) return `<h2>デッキ</h2><div class="row" style="margin-bottom:16px"><button class="hot" data-a="dnew">新しいデッキ</button><button data-a="dimp">デッキコードから作る</button></div><div class="lst">${allDecks().map(d => `<div><div class="g"><b>${esc(d.n)}</b><div class="mute">${deckErr(d).length ? `${deckN(d)}枚・調整が必要` : '50枚'}${d.pre ? '・はじめから入っているデッキ' : ''}</div></div><button data-ed="${esc(d.id)}">${d.pre ? '中身を見る' : '編集'}</button><button data-dcopy="${esc(d.id)}">複製</button>${d.pre ? '' : `<button class="ng" data-ddel="${esc(d.id)}">削除</button>`}</div>`).join('')}</div>`;
    const right = `<div><div id="dinfo">${deckInfo(d)}</div><div id="dlist">${deckList(d)}</div></div>`;
    const head = `<div class="row" style="margin-bottom:16px"><button data-a="dback">デッキ一覧へ</button>${d.pre ? `<h3 class="g" style="margin:0">${esc(d.n)}</h3><button class="hot" data-dcopy="${esc(d.id)}">複製して編集</button>` : `<input class="g" id="dname" maxlength="30" aria-label="デッキの名前" value="${esc(d.n)}">`}<button data-a="dcode">コードをコピー</button></div>`;
    if (d.pre) return head + right;
    return `${head}<div class="tabs dkt"><button data-dt="a" class="${UI.dt === 'a' ? 'on' : ''}">カードをさがす</button><button data-dt="b" id="dktn" class="${UI.dt === 'b' ? 'on' : ''}">デッキの中身（${deckN(d)}）</button></div><div class="dk ${UI.dt}"><div>${filterBar()}<div class="pool" id="poolw">${poolH(d)}</div></div>${right}</div>`;
  },
  records() {
    const R = S.recs.filter(r => UI.rf === 'all' || (UI.rf === 'real' ? r.m === 'real' : r.m === UI.rf)), w = R.filter(r => r.w).length;
    const grp = k => { const m = {}; for (const r of R) { const g = (m[r[k] || '（未入力）'] ??= [0, 0]); g[0]++; g[1] += r.w ? 1 : 0; } return Object.entries(m).sort((a, b) => b[1][0] - a[1][0]).slice(0, 12).map(([n, [t, w]]) => `<div class="win"><span>${esc(n)}</span><div class="tr"><i style="width:${(w / t) * 100}%"></i></div><b>${Math.round((w / t) * 100)}%（${w}勝${t - w}敗）</b></div>`).join(''); };
    const fr = f => { const a = R.filter(r => r.f === f); return a.length ? Math.round((a.filter(r => r.w).length / a.length) * 100) + '%' : '記録なし'; };
    return `<h2>対戦記録</h2><div class="tabs">${[['all', 'すべて'], ['real', '実際の対戦'], ['cpu', 'CPU戦'], ['duo', '2人対戦']].map(([k, t]) => `<button data-rf="${k}" class="${UI.rf === k ? 'on' : ''}">${t}</button>`).join('')}</div>
${R.length ? `<div class="row" style="gap:28px"><div><div class="big">${Math.round((w / R.length) * 100)}%</div>${R.length}戦 ${w}勝</div><div>先手の勝率 <b>${fr(1)}</b><br>後手の勝率 <b>${fr(0)}</b></div></div><div class="two"><div><h3>自分のデッキ別</h3>${grp('a')}</div><div><h3>相手のデッキ別</h3>${grp('b')}</div></div>` : '<p>まだ記録がありません。シミュレーターの試合は終わると自動で残ります。</p>'}
<h3>実際の対戦を記録する</h3><div class="box"><div class="row"><label class="f g">自分のデッキ<input id="r-a" data-keep list="dks" maxlength="30"></label><label class="f g">相手のデッキ<input id="r-b" data-keep list="dks" maxlength="30"></label><label class="f g">結果<select id="r-w" data-keep><option value="1">勝ち</option><option value="0">負け</option></select></label><label class="f g">先手・後手<select id="r-f" data-keep><option value="1">先手</option><option value="0">後手</option></select></label></div><datalist id="dks">${allDecks().map(d => `<option value="${esc(d.n)}">`).join('')}</datalist><label class="f" style="margin:10px 0">メモ<input id="r-m" data-keep maxlength="120"></label><button class="hot" data-a="radd">記録する</button></div>
${R.length ? `<h3>履歴</h3><div class="lst">${R.map(r => `<div><b style="color:${r.w ? 'var(--ok)' : 'var(--hot)'}">${r.w ? '勝ち' : '負け'}</b><div class="g">${esc(r.a)} 対 ${esc(r.b)}<div class="mute">${new Date(r.t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}・${{ real: '実際の対戦', cpu: 'CPU戦', hot: '一人二役', duo: '2人対戦' }[r.m] || ''}・${r.f ? '先手' : '後手'}${r.r ? `・${r.r}ラウンド` : ''}${r.memo ? '・' + esc(r.memo) : ''}</div></div><button class="ng" data-rdel="${esc(r.id)}">削除</button></div>`).join('')}</div>` : ''}`;
  },
};
function show(v) {
  if (v) UI.v = v; if (!VIEWS[UI.v] || (ADMIN && UI.v !== 'admin')) UI.v = HOME;
  document.querySelectorAll('#top [data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === UI.v); b.setAttribute('aria-current', b.dataset.v === UI.v); });
  $('#main').innerHTML = VIEWS[UI.v](); saveUI();
}
const kill = id => { S.dead[id] = 1; };
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('コピーしました'); } catch { dlg(`<p>コピーできなかったので、ここから選んでコピーしてください。</p><textarea rows="6" readonly>${esc(t)}</textarea>`); } }
function readCode(t) { const m = {}; for (const x of t.matchAll(/([A-Za-z]+\d*-\d{3})\s*[*x×]\s*(\d+)/g)) { const id = x[1].toUpperCase(); if (DB[id]) m[id] = Math.min(4, +x[2]); } return m; }
const ACT = {
  fclr() { UI.f = {}; show(); },
  dnew() { UI.ed = newDeck('新しいデッキ').id; UI.dt = 'a'; show(); },
  dimp() { const d = dlg('<label class="f">デッキコード<textarea id="dimpt" rows="5" maxlength="3000" placeholder="HB01-001*4 HB01-002*4 …"></textarea></label><div class="row" style="margin-top:10px"><button class="hot" id="dimpok">作る</button><button data-x>やめる</button></div>'); d.querySelector('#dimpok').onclick = () => { const t = d.querySelector('#dimpt').value, many = t.split(/\r?\n/).filter(l => l.startsWith('DECK|')); if (many.length) { let n = 0; for (const l of many.slice(0, 100)) { const [, nm, code] = l.split('|'), c = readCode(code || ''); if (Object.keys(c).length) { newDeck((nm || '読み込んだデッキ').slice(0, 30), c); n++; } } d.close(); show(); return toast(`${n}個のデッキを作りました`); } const c = readCode(t); if (!Object.keys(c).length) return toast('カード番号が読み取れませんでした'); d.close(); UI.ed = newDeck('読み込んだデッキ', c).id; show(); }; },
  dback() { UI.ed = null; show(); },
  dcode() { copy(deckCode(deckOf(UI.ed))); },
  radd() { const v = i => $('#r-' + i).value.trim(); S.recs.unshift({ id: uid(), t: Date.now(), at: Date.now(), m: 'real', a: v('a'), b: v('b'), w: +v('w'), f: +v('f'), memo: v('m') }); save(); show(); toast('記録しました'); },
};
$('#logout').onclick = () => sure('ログアウトしますか？デッキと記録はアカウントに残ります。', 'ログアウトする', () => HORO.logout());
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-x]'); if (!b) return; const D = b.dataset;
  if ('x' in D) return $('#dlg').close();
  if (D.v) { UI.ed = null; if (location.hash.slice(1) !== D.v) location.hash = D.v; else show(D.v); return; }
  if (D.a && ACT[D.a]) return ACT[D.a](b);
  if (D.card) { if (UI.v === 'decks') return addCard(D.card, 1); if (UI.v === 'admin') return editCard(D.card); return dlg(detail(DB[D.card])); }
  if (D.info) return dlg(detail(DB[D.info]));
  if (D.inc) return addCard(D.inc, 1); if (D.dec) return addCard(D.dec, -1);
  if (D.ed) { UI.ed = D.ed; return show(); }
  if (D.dcopy) { const s = deckOf(D.dcopy); UI.ed = newDeck((s.n + ' コピー').slice(0, 30), s.cards).id; show(); return toast('複製しました'); }
  if (D.ddel) return sure(`「${deckOf(D.ddel).n}」を削除しますか？元に戻せません。`, '削除する', () => { S.decks = S.decks.filter(d => d.id !== D.ddel); kill(D.ddel); save(); show(); });
  if (D.rdel) return sure('この記録を削除しますか？元に戻せません。', '削除する', () => { S.recs = S.recs.filter(r => r.id !== D.rdel); kill(D.rdel); save(); show(); });
  if (D.dt) { UI.dt = D.dt; return show(); } if (D.rf) { UI.rf = D.rf; return show(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f) { UI.f[t.dataset.f] = t.value; saveUI(); $('#poolw').innerHTML = poolH(UI.v === 'decks' ? deckOf(UI.ed) : null); }
  if (t.id === 'dname') { const d = S.decks.find(x => x.id === UI.ed); d.n = t.value.trim() || '名前のないデッキ'; d.at = Date.now(); save(); }
});

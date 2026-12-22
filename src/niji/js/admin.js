/* にじるーむ — admin.js（管理者用だけ）：カード一覧・編集・画像・取り込み/書き出し・点検・自己テスト・プレイ学習
 * アカウント・デッキ配布・更新履歴・ログは、ばぼるーむの管理者用と同じファイルを使う */
let adminTab = 'cards', cardMax = 60, acView = store.get('acView', 'grid'), acCols = store.get('acCols', 4);
const acF = makeFilter('admin', () => { cardMax = 60; renderCards(); });
const ATABS = { cards: ['acards', () => renderCards()], pub: ['apub', () => renderPublish()], users: ['ausers', () => renderUsers()], dist: ['adist', () => renderDist()], log: ['alog', () => renderLogAdmin()], plog: ['aplog', () => renderPlayLog()], check: ['achk', () => renderCheck()], test: ['atest', () => renderSelfTest()], learn: ['alearn', () => renderLearn()] };
const adminDraw = () => ATABS[adminTab][1]();
$('#atabs').addEventListener('click', e => {
  const b = e.target.closest('[data-at]'); if (!b) return; adminTab = b.dataset.at;
  document.querySelectorAll('#atabs [data-at]').forEach(x => x.classList.toggle('on', x === b));
  for (const [k, [id]] of Object.entries(ATABS)) $('#' + id).hidden = k !== adminTab;
  adminDraw();
});

/* ========== カード一覧 ========== */
function renderCards() {
  acF.draw($('#cfw')); const list = acF.apply(DB), el = $('#clist'), grid = acView === 'grid', more = list.length > cardMax ? `<button class="w100 span-all" id="cmore">もっと見る（残り${list.length - cardMax}種類）</button>` : '';
  $('#ccount').textContent = `${list.length} / ${DB.length} 種類`; $('#mstat').innerHTML = msHTML(); $('#accols').hidden = !grid; $('#accols').innerHTML = colSelHTML(acCols);
  document.querySelectorAll('#acv [data-av]').forEach(b => b.classList.toggle('on', b.dataset.av === acView));
  el.className = grid ? 'cgrid' : 'clist'; if (grid) setCols(el, acCols);
  el.innerHTML = list.slice(0, cardMax).map(c => (grid ? cardTile(c, 'data-edit', acCols, c.edited ? '<span class="acnew">未公開</span>' : '') : `<div>${cardInfo(c)}<div class="row mt4"><button data-edit="${esc(c.id)}">編集</button></div></div>`)).join('') + more || '<p class="mute span-all">該当するカードがありません。</p>';
}
$('#acv').addEventListener('click', e => { const b = e.target.closest('[data-av]'); if (b) { acView = b.dataset.av; store.set('acView', acView); renderCards(); } });
$('#accols').addEventListener('click', e => { const b = e.target.closest('[data-cols]'); if (b) { acCols = +b.dataset.cols; store.set('acCols', acCols); renderCards(); } });
$('#clist').addEventListener('click', e => { if (e.target.id === 'cmore') { cardMax += 120; return renderCards(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) editCard(b.dataset.edit); });
$('#cadd').addEventListener('click', () => editCard());
$('#cio').addEventListener('click', ioDlg);

/* ========== 編集 ========== */
const FXHELP = [['タイミング（前につけて「:」。ターン1回は「!:」）', TIMING, k => (k === 'tr' ? 'trRG:' : k + ':')], ['条件（後ろに「>」、「&」でつなぐ。「!」をつけると逆）', CONDN, k => k], ['対象（動きの後ろに [ ] で。「.」でつなぐ）', FILT, k => k], ['いつも働く動き', STATN, k => k], ['タイミングつきの動き（「,」その後、「/」こうした場合、末尾「?」してもよい）', ACTN, k => k]];
const say1 = v => { try { return typeof v === 'string' ? v : v(3, ''); } catch { return ''; } };
const needN = v => typeof v === 'function' && /\$\{\+?n/.test(v.toString());
const helpH = () => `<details class="fxh"><summary>効果コードの書き方</summary><p>効果は「タイミング:条件&amp;条件&gt;動き」を「;」でつないで書きます。たとえば <code>BLOCK;enter:niji5&gt;draw1</code> は「ブロッカー。登場時、自分のにじエリアが5枚以上なら1枚引く」、<code>win!:disc1?/tate[me]</code> は「バトル勝利時・ターン1回、手札1枚をログに置いてもよい。こうした場合、このカードをタテにする」です。</p>${FXHELP.map(([h, o, f]) => `<b>${h}</b><table class="ltab">${Object.entries(o).map(([k, v]) => `<tr><td><code>${esc(f(k))}${o !== FILT && needN(v) ? '3' : ''}</code></td><td class="tl">${esc(say1(v))}</td></tr>`).join('')}</table>`).join('')}</details>`;
function cardErr(c) {
  const e = fxErrors(c.fx).slice();
  if (!idOk(c.id)) e.push('番号は NJ-BP01-001 のように書いてください'); if (!c.n || c.n.length > 40) e.push('名前を40文字以内で入れてください');
  if (!KINDN[c.k]) e.push('種類が L・E・S・C ではありません'); if (!CLSN[c.c]) e.push('クラスが S・L・C・T ではありません'); if (!(c.cost >= 0 && c.cost <= 20)) e.push('レベルが0〜20ではありません'); if (!(c.pow >= 0 && c.pow <= 50000)) e.push('パワーが0〜50000ではありません');
  if (!/^R?O?Y?G?B?I?V?$/.test(c.cl)) e.push('色は ROYGBIV の順で書いてください'); if (c.tg.length > 120 || c.lim.length > 80) e.push('タグか限定が長すぎます'); return e;
}
function putCard(c, more = { ok: 1, miss: undefined }) { setEnt(c.id, { ...ENT[c.id], l: cardLine(c), ...more }); }
function editCard(id) {
  const c = id ? { ...BY[id] } : { id: 'NJ-BP01-001', n: '', k: 'L', c: 'S', cost: 1, pow: 4000, cl: 'R', tg: '', lim: '', io: 0, fx: '' }, base = !!MA.cards[id], E = ENT[id] || {};
  const s = (k, l, o) => `<label>${l}<select id="e-${k}">${o.map(([v, t]) => `<option value="${esc(v)}"${String(c[k]) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`, i = (k, l, a = '') => `<label>${l}<input id="e-${k}" value="${esc(c[k])}" ${a}></label>`;
  openDlg(`<h3>${id ? 'カードを編集' : '新しいカード'}</h3>${id && IMG[id] ? `<div class="edimg" style="${imgCss(id)}"></div>` : ''}<div class="cols2">${i('id', '番号', (id ? 'readonly ' : '') + 'maxlength="16"')}${i('n', '名前', 'maxlength="40"')}${s('k', '種類', Object.entries(KINDN))}${s('c', 'クラス', Object.entries(CLSN))}${i('cost', 'レベル', 'type="number" min="0" max="20"')}${i('pow', 'パワー', 'type="number" min="0" max="50000" step="1000"')}${i('cl', '色（ROYGBIV の順）', 'maxlength="7" autocapitalize="characters"')}${i('tg', 'タグ（空白区切り・#なし）', 'maxlength="120"')}${i('lim', '限定（例：同じ#）', 'maxlength="80"')}${s('io', 'IRIS ONE', [['0', 'いいえ'], ['1', 'はい（1枚まで）']])}</div>
<label>効果コード<input id="e-fx" maxlength="300" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(c.fx)}"></label><label>効果の文（公式の文。アプリにはこのまま出ます）<textarea id="e-tx" rows="4" maxlength="1500">${esc(E.tx || '')}</textarea></label><div id="e-out" class="ctext"></div>${helpH()}<label>カード画像<input type="file" id="e-img" accept="image/*"></label>
<div class="row"><button type="button" class="hot" id="e-ok">保存</button><button value="x">やめる</button>${id && BY[id].edited ? `<button type="button" class="ng" id="e-rs">${base ? '公開中の内容に戻す' : '削除'}</button>` : ''}${id && base ? '<button type="button" class="ng" id="e-rm">削除</button>' : ''}</div>`);
  const get = () => parseCardLine(CARD_KEYS.map(k => $('#e-' + k).value.replace(/\|/g, '')).join('|')), out = $('#e-out');
  const pv = () => { if (!$('#e-id')) return []; const g = get(), e = cardErr(g); out.innerHTML = e.length ? `<span class="bad">${e.map(esc).join('<br>')}</span>` : descFx(g).map(t => '・' + esc(t)).join('<br>') || '効果なし'; return e; }, done = t => { saveDR(); buildDB(); dlg.close(); adminDraw(); if (t) toast(t); };
  dlgf.oninput = pv; pv();
  $('#e-ok').onclick = async () => {
    if (pv().length) return toast('赤い文字のところを直してください'); const g = get(), f = $('#e-img').files[0]; if (!id && BY[g.id]) return toast('その番号はもう使われています');
    putCard(g, { ok: 1, miss: undefined, tx: $('#e-tx').value.replace(/\r/g, '').trim() }); if (f) try { await putImg(g.id, await shrinkImg(f)); } catch { toast('画像を読み込めませんでした'); } done('下書きに保存しました');
  };
  if ($('#e-rs')) $('#e-rs').onclick = () => { delete DR.cards[id]; done(); loadImgs(); };
  if ($('#e-rm')) $('#e-rm').onclick = () => confirmDlg(`《${c.n}》を消しますか？公開すると、全員のアプリから消えます。`, () => { setEnt(id, null); hideImg(id); saveDR(); buildDB(); adminDraw(); });
}
async function shrinkImg(f) { const b = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(1, 480 / b.width); c.width = b.width * s; c.height = b.height * s; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); }

/* ========== 取り込み / 書き出し ========== */
function ioDlg() {
  openDlg(`<h3>取り込み / 書き出し</h3>${officialH()}
<div class="box"><h3 class="mb6">画像をまとめて付ける</h3><p class="mute fs13 m0">ファイル名に番号（例：NJ-BP01-001）が入っていれば、自動で振り分けます。</p><input id="io-im" type="file" accept="image/*" multiple aria-label="カード画像を選ぶ"><button type="button" class="ng" id="io-clr">画像を全部外す</button></div>
<div class="box"><h3 class="mb6">文字で書き出す・取り込む</h3><p class="mute fs13 m0">1行に1枚「番号|名前|種類 L E S C|クラス S L C T|レベル|パワー|色 ROYGBIV|タグ（空白区切り）|限定|IRIS ONE 1か0|効果コード」</p><button type="button" id="io-out">全カードをコピー</button><textarea id="io-t" rows="4" maxlength="200000" aria-label="取り込むデータ"></textarea><button type="button" id="io-in">取り込む</button></div>
<div class="box"><h3 class="mb6">引っ越しファイル（開発 ⇔ 本番）</h3><p class="mute fs13 m0">カードの情報・画像・はじめのデッキを、まとめて1つのファイルにします。もう片方の管理者用アプリで読み込み、「マスタに公開」を押すと同じ内容になります。</p><button type="button" id="io-mvo">書き出す</button><label class="filebtn">読み込む<input id="io-mvi" type="file" accept=".json,application/json"></label></div><button value="x" class="pri">閉じる</button>`);
  $('#io-mvo').onclick = moveOut; $('#io-mvi').onchange = e => e.target.files[0] && moveIn(e.target.files[0]);
  $('#iobm').onclick = () => copyText(bmURL(), 'ブックマークレットをコピーしました'); $('#ioread').onclick = e => readOfficial(e.target); $('#io-out').onclick = () => copyText(DB.map(cardLine).join('\n'));
  const fin = (t, bad) => { saveDR(); buildDB(); adminDraw(); openDlg(`<p>${esc(t)}</p>${bad.length ? `<p class="mute">できなかったもの（${bad.length}）<br>${bad.slice(0, 20).map(esc).join('<br>')}</p>` : ''}<button value="x" class="pri">閉じる</button>`); };
  $('#io-in').onclick = () => { let n = 0; const bad = []; for (const l of $('#io-t').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 2000)) { const c = parseCardLine(l), e = cardErr(c); if (e.length) bad.push(`${l.slice(0, 30)}：${e[0]}`); else { putCard(c); n++; } } fin(`カード${n}種類を下書きに取り込みました。`, bad); };
  $('#io-clr').onclick = () => confirmDlg('カード画像を全部外しますか？公開すると、全員のアプリから画像が消えます。', () => { for (const [id, e] of Object.entries(ENT)) if (e.img) { setEnt(id, { ...e, img: undefined, up: undefined }); hideImg(id); } saveDR(); buildDB(); adminDraw(); });
  $('#io-im').onchange = async e => {
    let n = 0; const bad = []; for (const f of e.target.files) { const m = /NJ[-_]([a-z0-9]+)[-_](\d{2,3})/i.exec(f.name), id = m && `NJ-${m[1]}-${m[2]}`.toUpperCase(); try { if (!id || !BY[id]) throw 0; await putImg(id, await shrinkImg(f)); n++; } catch { bad.push(f.name); } }
    fin(`${n}枚の画像を付けました。「マスタに公開」で全員に届きます。`, bad);
  };
}

/* 引っ越しファイル：{ app, v, cards: { 番号: 情報 }, decks, imgs: { 画像の名前: base64 } }。外から来たデータなので、形と画像の中身（sha256）を確かめたものだけ下書きに入れる */
const MOVE_APP = 'nijiroom-move', MOVE_KEYS = ['l', 'img', 'kana', 'rar', 'set', 'il', 'tx', 'miss', 'ok'], imgType = k => ({ jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[k.split('.')[1]];
const moveMsg = t => { openDlg(`<p role="status">${esc(t)}</p><button value="x" class="pri">閉じる</button>`); };
async function moveOut() {
  const names = [...new Set(Object.values(ENT).map(e => e.img).filter(okImgName))], imgs = {}; let i = 0;
  try {
    for (const k of names) {
      if (i++ % 10 === 0) moveMsg(`画像を集めています… ${i} / ${names.length}`);
      const b = (await idb('readonly', s => s.get(k)).catch(() => null)) || (await SB.download('niji/img/' + k));
      imgs[k] = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => ng(r.error); r.readAsDataURL(b); });
    }
    const cards = Object.fromEntries(Object.entries(ENT).map(([id, { up, ...e }]) => [id, e]));
    saveFile(`niji-move-${today()}.json`, new Blob([JSON.stringify({ app: MOVE_APP, v: 1, cards, decks: PRESETS, imgs })], { type: 'application/json' }));
    moveMsg(`カード${DB.length}種類・画像${names.length}枚・はじめのデッキ${PRESETS.length}個を書き出しました。もう片方の管理者用アプリの「取り込み / 書き出し」で読み込んでください。`);
  } catch (e) { moveMsg('書き出せませんでした。電波のよいところで、もう一度試してください。'); }
}
async function moveIn(f) {
  if (f.size > 80 * 1024 * 1024) return moveMsg('ファイルが大きすぎます。');
  moveMsg('読み込んでいます…'); let D;
  try { D = JSON.parse(await f.text()); if (D.app !== MOVE_APP || !D.cards || typeof D.cards !== 'object' || !D.imgs || typeof D.imgs !== 'object') throw 0; } catch { return moveMsg('にじるーむの引っ越しファイルではありません。'); }
  let n = 0, m = 0; const bad = [], L = Object.entries(D.cards).slice(0, 3000);
  for (const [id, x] of L) {
    if (!okEnt(id, x)) { bad.push(id.slice(0, 20)); continue; }
    const e = Object.fromEntries(MOVE_KEYS.filter(k => x[k] !== undefined).map(k => [k, x[k]]));
    if (e.img && !(MA.cards[id]?.img === e.img)) {
      try {
        const s = atob(String(Object.hasOwn(D.imgs, e.img) ? D.imgs[e.img] : '')), buf = Uint8Array.from(s, c => c.charCodeAt(0)); if (await sha256Hex(buf) !== e.img.slice(0, 64)) throw 0;
        const b = new Blob([buf], { type: imgType(e.img) }); await idb('readwrite', s => { s.put(b, e.img); }); showImg(id, e.img, b); e.up = 1; m++;
      } catch { bad.push(id + ' の画像'); if (ENT[id]?.img) { e.img = ENT[id].img; if (ENT[id].up) e.up = 1; } else delete e.img; }
    }
    setEnt(id, e); n++;
  }
  const decks = (Array.isArray(D.decks) ? D.decks : []).filter(okPreset).slice(0, 50).map(d => ({ id: d.id.slice(0, 40), n: d.n.slice(0, 40), cards: d.cards }));
  if (decks.length) DR.decks = canon(decks) === canon(MA.decks) ? undefined : decks;
  saveDR(); buildDB(); adminDraw();
  moveMsg(`カード${n}種類・画像${m}枚・はじめのデッキ${decks.length}個を下書きに入れました。「公開」タブの「マスタに公開」で全員に届きます。${bad.length ? `読み込めなかったもの（${bad.length}）：${bad.slice(0, 10).join('、')}` : ''}`);
}

/* ========== 点検・自己テスト ========== */
function renderCheck() {
  const noTx = DB.filter(c => c.sum), bad = DB.flatMap(c => cardErr(c).map(e => [c, e])), nc = needCheck(), pd = PRESETS.filter(d => deckCheck(d).errs.length), noImg = DB.filter(c => !ENT[c.id].img), it = (ok, t, x = '') => `<div class="urow"><div><b class="${ok ? 'okc' : 'bad'}">${ok ? '✓' : '！'} ${t}</b>${x}</div></div>`, ed = L => `<div class="row mt4">${L.slice(0, 60).map(([id, t]) => `<button type="button" data-edit="${esc(id)}">${esc(t)}</button>`).join('')}</div>`;
  $('#achk').innerHTML = `<div class="box"><p class="mute fs14">カードの情報とアプリの状態を確かめます。番号を押すと直せます。</p>${it(!bad.length, bad.length ? `直したほうがよいカード ${bad.length}件` : `カード${DB.length}種類の形に問題はありません`, bad.length ? ed(bad.map(([c, e]) => [c.id, `${c.id} ${c.n}：${e}`])) : '')}
${it(!nc.length, nc.length ? `効果の確認が必要なカード ${nc.length}種類` : '効果はすべて読み取れています', nc.length ? '<p class="mute fs13 m0">自動で読み取れなかった効果があります。公式の文を見て効果コードを直し、保存すると一覧から消えます。</p>' + ed(nc.map(([id, v]) => [id, `${id} ${BY[id].n}（${v.miss[0]}）`])) : '')}
${it(!noTx.length, noTx.length ? `公式の文がまだないカード ${noTx.length}種類` : '効果の文はすべて公式の文です', noTx.length ? '<p class="mute fs13 m0">いまは要約が出ています。「取り込み / 書き出し」で公式のカード検索をもう一度取り込んで公開すると、公式の文に変わります。</p>' : '')}
${it(!noImg.length, noImg.length ? `画像のないカード ${noImg.length}種類` : 'すべてのカードに画像があります', noImg.length ? `<p class="mute fs13 m0">${noImg.slice(0, 40).map(c => esc(c.id)).join('、')}${noImg.length > 40 ? ' ほか' : ''}</p>` : '')}
${it(!pd.length, pd.length ? `調整が必要なはじめのデッキ：${pd.map(d => esc(d.n)).join('、')}` : 'はじめのデッキに問題はありません')}
${it(!ERRLOG.length, ERRLOG.length ? `この端末で起きたエラー ${ERRLOG.length}件` : 'エラーは起きていません', ERRLOG.length ? `<p class="mute fs13 m0">${ERRLOG.slice(-10).map(esc).join('<br>')}</p>` : '')}</div>`;
}
let stId = 0;
function renderSelfTest() {
  const L = [...PRESETS.map(d => ({ id: d.id, name: d.n, cards: d.cards })), ...DECKS.filter(d => !PRESETS.some(p => p.id === d.id))].filter(d => !deckCheck(d).errs.length), o = k => L.map((d, i) => `<option value="${i}"${i === k ? ' selected' : ''}>${esc(d.name)}</option>`).join('');
  $('#atest').innerHTML = `<div class="box"><h3 class="mb6">自己テスト（CPU同士）</h3><p class="mute fs14">CPU同士で何試合も戦わせて、効果の動きにエラーがないかと、デッキの勝率を見ます。</p><div class="cols2"><label>デッキA<select id="t-a">${o(0)}</select></label><label>デッキB<select id="t-b">${o(1)}</select></label><label>試合数<select id="t-n"><option>50</option><option>200</option><option>500</option></select></label></div><button type="button" class="hot mt6" id="t-go"${L.length ? '' : ' disabled'}>テストする</button><div id="tout" aria-live="polite" class="mt6"></div></div>`;
  $('#t-go').onclick = async e => {
    const A = L[$('#t-a').value], B = L[$('#t-b').value], N = +$('#t-n').value, out = $('#tout'), er = [], my = ++stId, bar = (n, p, t) => `<div class="wbar"><span>${esc(n)}</span><i><em style="width:${p}%"></em></i><b>${t}</b></div>`; let w = 0, f = 0, r = 0, done = 0; e.target.disabled = true;
    for (let i = 0; i < N && out.isConnected && my === stId; i++) {
      const X = new Game({ decks: [A.cards, B.cards], names: ['A', 'B'], seed: i + 1, first: i % 2 }, BY, { ask: q => Cpu.pick(X, q, 1) });
      try { await X.play(); w += X.winner === 0; f += X.winner === i % 2; r += X.round; done++; } catch (x) { er.push(`${i + 1}試合目：${x.message}`); }
      if (i % 10 === 9) { out.innerHTML = bar(`${i + 1} / ${N}試合`, ((i + 1) / N) * 100, ''); await new Promise(r => setTimeout(r)); }
    }
    e.target.disabled = false; const pc = n => Math.round((n / Math.max(1, done)) * 100);
    out.innerHTML = [[A.name, w], [B.name, done - w], ['先攻', f]].map(([n, v]) => bar(n, pc(v), pc(v) + '%')).join('') + `<p>平均${(r / Math.max(1, done)).toFixed(1)}ターン・エラー${er.length}件</p>${er.slice(0, 10).map(esc).join('<br>')}`;
  };
}

/* ========== プレイ学習（みんなの対戦の記録）========== 記録の中身（デッキ名・名前など）は本人が書いた文字＝データ */
let LRN = [];
async function renderLearn() {
  const el = $('#alearn'); el.innerHTML = '<p class="mute">読み込み中…</p>';
  try { LRN = []; for (let o = 0; o < 5000; o += 200) { const p = (await SB.rpc('niji_learn_page', { p_offset: o, p_limit: 200 })) || []; LRN.push(...p); if (p.length < 200) break; } } catch (e) { return void (el.innerHTML = loadErrHTML(e)); }
  const M3 = { cpu: '自分 vs CPU', hot: '自分 vs 自分', duo: '2人で対戦' }, cpu = LRN.filter(g => g.mode === 'cpu'), win = cpu.filter(g => g.winner === 0).length;
  el.innerHTML = `<div class="box"><h3 class="mb6">プレイ学習</h3><p class="mute fs14">CPU戦・1台での対戦の手順が、終わるたびに届きます（オンライン対戦は集めません）。書き出したファイルを渡してもらえれば、CPUを強くする材料にできます。</p><p>${LRN.length}試合${cpu.length ? `・CPU戦の人間の勝率 ${Math.round((win / cpu.length) * 100)}%（${cpu.length}試合）` : ''}</p><div class="row"><button type="button" class="pri" data-ln="out"${LRN.length ? '' : ' disabled'}>記録を書き出す</button><button type="button" class="ng" data-ln="purge"${LRN.length ? '' : ' disabled'}>全部消す</button></div></div>
${LRN.slice(0, 100).map((g, i) => `<div class="urow"><div><b>${esc((g.dn || [])[0])}</b> 対 <b>${esc((g.dn || [])[1])}</b><div class="mute fs13">${esc(g.byName || g.by)}・${M3[g.mode] || ''}・${+g.round || 0}ターン・${esc((g.names || [])[g.winner])}の勝ち・${fmtDate(g.saved)}</div></div><div class="row"><button type="button" data-ln="see" data-i="${i}">流れを見る</button></div></div>`).join('')}`;
}
$('#alearn').addEventListener('click', async e => {
  const b = e.target.closest('[data-ln]'); if (!b) return; const a = b.dataset.ln;
  if (a === 'out') saveFile(`niji-learn-${today()}.json`, new Blob([JSON.stringify({ app: 'nijiroom-learn', v: 1, games: LRN })], { type: 'application/json' }));
  if (a === 'purge') confirmDlg(`${LRN.length}試合の記録を全部消しますか？元に戻せません。`, async () => { try { await SB.rpc('niji_learn_purge', {}); toast('消しました'); } catch { toast('消せませんでした'); } renderLearn(); });
  if (a === 'see') { // 種と手の並びから、もう一度動かしてログを作る
    const g = LRN[b.dataset.i]; let t = [];
    try { const L = g.log.slice(), X = new Game({ decks: g.decks, names: g.names.map(n => String(n).slice(0, 12)), seed: g.seed, first: g.first }, Object.fromEntries(g.cards.map(parseCardLine).map(c => [c.id, c])), { ask: () => (L.length ? L.shift()[0] : Promise.reject(new Error('ここまで'))) }); await X.play().catch(() => {}); t = X.log; } catch {}
    openDlg(`<h3>${esc(g.dn[0])} 対 ${esc(g.dn[1])}</h3><div class="hlog hlb">${t.map(x => `<div class="p${+x.p}">${esc(x.t)}</div>`).join('') || '再現できませんでした'}</div><button value="x" class="pri">閉じる</button>`);
  }
});

/* 文字をコピーする（できない時は、選んでコピーできる画面を出す） */
async function copyText(t, done = 'コピーしました') {
  try { await navigator.clipboard.writeText(t); toast(done); }
  catch (e) { openDlg(`<p>コピーできなかったので、ここから選んでコピーしてください。</p><textarea rows="6" readonly>${esc(t)}</textarea><button value="x">閉じる</button>`); }
}

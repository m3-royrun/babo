/* まべるーむ — import.js（管理者用だけ）：公式カードリストの取り込み。ブックマークレット本体と、取り込み画面
 * 日本語訳と効果コードは、取り込む時に ja.js の readText() が作り、訳はマスタの ja に入れる */

/* ---- ブックマークレット本体（公式の「Card List」の上で動く） ----
 * この関数を文字にして javascript: の URL にする。改行が消えても動くよう、行コメントは使わず、文は ; で終える。
 * 公式ページのしくみ：カードの絵を押すと、番号・Rarity・Level・Attack Range・Battle Power・Color・Trait・Effect が出る。
 * 内部のデータの形はわからないので、人が見るのと同じように1枚ずつ開いて、画面の文字を読む（見出しの言葉をたよりにする） */
function mvBookmarklet() {
  var OLD = document.getElementById('mv-pick'); if (OLD) { OLD.remove(); return; }
  var IW = 480, stop = false, out = '', count = 0, NO = /^[A-Z]{1,6}\d{0,4}(?:-[A-Z0-9]{1,8}){1,3}$/;
  var box = document.createElement('div'); box.id = 'mv-pick';
  box.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#fff;color:#1b1b1f;border:3px solid #d8151f;border-radius:14px;padding:16px;font:15px/1.6 sans-serif;box-shadow:0 6px 30px #000a;text-align:left';
  var el = function (tag, text, css) { var e = document.createElement(tag); if (text) { e.textContent = text; } if (css) { e.style.cssText = css; } return e; };
  var btn = function (text, hot, fn) { var b = el('button', text, 'min-height:44px;padding:6px 14px;margin:8px 8px 0 0;border:0;border-radius:8px;font:bold 15px sans-serif;cursor:pointer;' + (hot ? 'background:#d8151f;color:#fff' : 'background:#e8e8ec;color:#1b1b1f')); b.type = 'button'; b.onclick = fn; return b; };
  var msg = el('div', '', 'margin-top:10px'); msg.setAttribute('role', 'status'); var say = function (t) { msg.textContent = t; };
  box.append(el('b', 'まべるーむ カード取り込み v2', 'display:block;font-size:17px')); document.body.append(box);
  var shut = function () { return btn('閉じる', false, function () { stop = true; box.remove(); }); };
  if (!/(^|\.)marvelherorush\.com$/.test(location.hostname) || location.pathname.indexOf('/en/cards') !== 0) {
    var a = el('a', '公式のカードリスト（英語）を開く', 'color:#d8151f;font-weight:bold'); a.href = 'https://www.marvelherorush.com/en/cards';
    box.append(el('div', '公式の「Cardlist」（英語）のページで、もう一度押してください。'), a, el('br'), shut()); return;
  }
  var nap = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var wait = async function (f, ms) { var t = Date.now(); for (;;) { var v = f(); if (v) { return v; } if (Date.now() - t > (ms || 6000)) { return null; } await nap(20); } };
  var tx = function (e) { return (e && (e.innerText || e.textContent) || '').replace(/\u00a0/g, ' ').trim(); };
  var leaf = function (root, f) { var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT), e; while ((e = w.nextNode())) { if (!e.childElementCount && !box.contains(e) && f((e.textContent || '').trim(), e)) { return e; } } return null; };
  var seen = function (e) { return e.getClientRects().length > 0; };
  var modal = function () {
    var n = leaf(document.body, function (t, e) { return t.length <= 24 && NO.test(t) && /\d/.test(t) && seen(e); }); if (!n) { return null; }
    var r = n; while (r && r !== document.body && !(r.querySelector('img') && leaf(r, function (t) { return t === 'Rarity'; }))) { r = r.parentElement; }
    return r && r !== document.body ? { root: r, no: n } : null;
  };
  var pics = function () { var m = modal(); return Array.from(document.querySelectorAll('img')).filter(function (i) { return /marvel-tcg|janime/.test(i.currentSrc || i.src) && i.alt && seen(i) && !(m && m.root.contains(i)) && !i.closest('a,header,footer,nav') && getComputedStyle(i.closest('[class]') || i).visibility !== 'hidden' && i.getBoundingClientRect().height > i.getBoundingClientRect().width * 1.15; }); };
  var total = function () { var e = leaf(document.body, function (t) { return /^Total\s+[\d,]+\s+results?$/i.test(t); }); return e ? +/([\d,]+)/.exec(e.textContent)[1].replace(/,/g, '') : 0; };
  var goPage = async function (n, ms) {
    var g = leaf(document.body, function (t) { return /^Go to$/i.test(t); }), p = g; while (p && p !== document.body && !leaf(p, function (t) { return /^Per Page$/i.test(t); })) { p = p.parentElement; }
    var b = p && leaf(p, function (t, e) { if (t !== String(n)) { return false; } var k = e; while (k && k.parentElement !== p) { k = k.parentElement; } return !leaf(k, function (s) { return /^(Per Page|Go to)$/i.test(s); }); });
    if (!b) { return false; } var was = pics().map(function (i) { return i.src; }).join(); b.click();
    return !!(await wait(function () { var L = pics(); return L.length && L.map(function (i) { return i.src; }).join() !== was; }, ms || 12000));
  };
  var read = function (m) {
    var val = function (k) { var l = leaf(m.root, function (t) { return t === k; }), v = l && l.nextElementSibling; return tx(v); };
    var nm = m.no.previousElementSibling, im = Array.from(m.root.querySelectorAll('img')).filter(function (i) { var b = i.getBoundingClientRect(); return b.height > 90; })[0];
    return { no: tx(m.no), name: tx(nm), rar: val('Rarity'), level: val('Level'), range: val('Attack Range'), power: val('Battle Power'), color: val('Color'), trait: val('Trait'), text: val('Effect'), src: im ? im.currentSrc || im.src : '' };
  };
  /* 「×」は画像ではなく SVG（図形）。SVG には click() がないので、マウスの動きを送る。だめなら、近くの押せそうな物・Esc も試す */
  var tap = function (e) { ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (t) { var K = t.indexOf('pointer') === 0 ? PointerEvent : MouseEvent; e.dispatchEvent(new K(t, { bubbles: true, cancelable: true, view: window })); }); };
  var canShut = true;
  var closeIt = async function (m) {
    if (!canShut) { return false; }
    var big = function (e) { var b = e.getBoundingClientRect(); return b.width > 70 || b.height > 70 || !b.width; }, gone = function () { return !modal(); };
    var L = Array.from(m.root.querySelectorAll('svg,img,button,[class*=close],i,span,div')).filter(function (e) { return !big(e) && !e.closest('a') && (/^(svg|img|button)$/i.test(e.tagName) || /close/i.test(e.getAttribute('class') || '') || getComputedStyle(e).cursor === 'pointer'); }).slice(0, 5);
    for (var i = 0; i < L.length; i++) { tap(L[i]); if (await wait(gone, i ? 500 : 1500)) { return true; } }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true })); if (await wait(gone, 400)) { return true; }
    canShut = false; return false;
  };
  var mark = function (m) { return tx(m.root) + Array.from(m.root.querySelectorAll('img')).map(function (x) { return x.src; }).join(); };
  var shrink = async function (u) {
    var r = await fetch(u, { mode: 'cors' }); if (!r.ok) { throw new Error(r.status); }
    var b = await createImageBitmap(await r.blob()), s = Math.min(1, IW / b.width), v = document.createElement('canvas'); v.width = Math.round(b.width * s); v.height = Math.round(b.height * s);
    var x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, v.width, v.height); return v.toDataURL('image/jpeg', 0.85);
  };
  if (!pics().length) { box.append(el('div', 'カードが見つかりませんでした。カードの絵が並んでから、もう一度押してください。'), shut()); return; }
  box.append(el('div', 'いまの検索結果 ' + (total() || '?') + '件を、1枚ずつ開いて集めます。新しい弾だけ集めたい時は、先に公式の「Product Series」で絞ってください。終わるまで、この画面を開いたままにしてください。', 'margin-top:6px;font-size:14px'));
  var lb = el('label', '', 'display:flex;gap:8px;align-items:center;min-height:36px'), pic = document.createElement('input'); pic.type = 'checkbox'; pic.checked = true; pic.style.cssText = 'width:20px;height:20px;flex:none;appearance:auto;margin:0'; lb.append(pic, el('span', 'カード画像も入れる（自分用）')); box.append(lb);
  var act = el('div'); box.append(act, msg);
  var RANK = ['C', 'R', 'SR', 'GR', 'UR', 'MR', 'SEC', 'PR', 'ER', 'TR', 'HR'], rank = function (r) { var i = RANK.indexOf(r); return i < 0 ? 50 : i; };
  var run = async function () {
    stop = false; act.replaceChildren(btn('やめる', false, function () { stop = true; })); var map = {}, skip = 0, miss = 0, all = total(), done1 = 0;
    var trouble = ''; canShut = true;
    try {
      try {
      if (modal()) { await closeIt(modal()); }
      await goPage(1, 1200);
      var per = pics().length, pages = all ? Math.ceil(all / per) : 1;
      for (var p = 1; p <= pages && !stop; p++) {
        if (p > 1 && !(await goPage(p))) { throw new Error(p + 'ページ目に進めませんでした'); }
        var L = pics();
        for (var i = 0; i < L.length && !stop; i++) {
          if (!document.contains(L[i])) { L = pics(); if (!L[i]) { miss++; continue; } } say('カードを読んでいます… ' + (++done1) + ' / ' + (all || '?'));
          var m0 = modal(), was = m0 ? mark(m0) : '', open = function () { var x = modal(); return x && mark(x) !== was ? x : null; };
          tap(L[i]); var m = await wait(open, 2500); if (!m && L[i].parentElement) { tap(L[i].parentElement); m = await wait(open, 2500); } if (!m) { miss++; if (miss > 9 && miss === done1) { throw new Error('カードを開けませんでした'); } continue; }
          if (was) { await nap(60); }
          await wait(function () { m = modal(); return m && tx(m.no.previousElementSibling); }, 1500); var c = read(m); await closeIt(m);
          if (/RUSH ?POINT/i.test(c.name) || !c.level || !c.power) { skip++; continue; }
          var o = map[c.no]; if (!o) { o = map[c.no] = Object.assign(c, { rar: c.rar ? [c.rar] : [], rk: rank(c.rar) }); } else { if (c.rar && o.rar.indexOf(c.rar) < 0) { o.rar.push(c.rar); } if (rank(c.rar) < o.rk) { o.rk = rank(c.rar); o.src = c.src || o.src; } if (!o.text) { o.text = c.text; } }
        }
      }
      } catch (e) { trouble = e.message; }
      if (stop) { say('やめました。'); menu(); return; }
      var A = Object.values(map), bad = 0, why = ''; if (!A.length) { throw new Error(trouble || 'カードが見つかりませんでした'); }
      if (pic.checked) {
        for (var q = 0; q < A.length && !stop; q++) { say('画像を入れています… ' + (q + 1) + ' / ' + A.length + (bad ? '（失敗' + bad + '）' : '')); try { A[q].img = await shrink(A[q].src); } catch (e) { bad++; why = e.message; if (bad > 5 && bad === q + 1) { break; } } }
      }
      if (stop) { say('やめました。'); menu(); return; }
      A.forEach(function (o) { delete o.rk; delete o.src; }); A.sort(function (a, b) { return a.no < b.no ? -1 : 1; }); count = A.length; out = JSON.stringify({ app: 'marveroom', v: 1, at: new Date().toISOString(), cards: A });
      say(count + '種類を集めました（' + (out.length / 1048576).toFixed(1) + 'MB・画像' + A.filter(function (o) { return o.img; }).length + '枚・ラッシュポイントなど' + skip + '件はのぞきました' + (miss ? '・開けなかったカード' + miss + '件' : '') + '）。ファイルに保存して、まべるーむの管理者用で取り込んでください。');
      if (trouble) { msg.append(el('div', '途中で止まりました（' + trouble + '）。ここまでの分は、このまま取り込めます。', 'margin-top:8px;font-size:13px;font-weight:bold;color:#b3121b')); }
      if (bad) { msg.append(el('div', '画像は公式サイトの都合で入れられないことがあります（' + why + '）。カードの文と日本語訳は、このまま取り込めます。', 'margin-top:8px;font-size:13px;background:#f3f3f5;padding:8px;border-radius:8px')); }
      act.replaceChildren(btn('ファイルに保存', true, file), btn('コピー', false, copy), btn('もう一度', false, function () { say(''); menu(); }), shut());
    } catch (e) { say('うまくいきませんでした：' + e.message); menu(); }
  };
  var file = function () { var d = document.createElement('a'), u = URL.createObjectURL(new Blob([out], { type: 'application/json' })); d.href = u; d.download = 'marveroom-cards.json'; document.body.append(d); d.click(); d.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); say('ファイル「marveroom-cards.json」を保存しました。'); };
  var copy = async function () { try { await navigator.clipboard.writeText(out); say(count + '種類をコピーしました。まべるーむに貼り付けてください。'); } catch (e) { say('コピーできませんでした。「ファイルに保存」を使ってください。'); } };
  var menu = function () { act.replaceChildren(btn('カードを集める', true, run), shut()); };
  menu();
}
const bmURL = () => 'javascript:' + encodeURIComponent('(' + mvBookmarklet.toString() + ')();void 0');

/* ---- 取り込み ---- */
const normFx = s => (s || '').split(';').sort().join(';');
const str = (v, n) => String(v ?? '').normalize('NFC').replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n), arr = v => (Array.isArray(v) ? v : [v]).map(x => str(x, 80)).filter(Boolean).slice(0, 12);
const colsOf = v => { const s = String(v ?? '').toLowerCase(), w = { R: 'red', Y: 'yellow', B: 'blue', G: 'green', P: 'purple', O: 'orange' }; return [...COLS].filter(k => s.includes(w[k])).join(''); };
function fromOfficial(o) { // ブックマークレットの1枚 → まべるーむのカード
  const tx = String(o.text ?? '').normalize('NFC').replace(/\r/g, '').replace(/[<>]/g, '').trim().slice(0, 2000), t = /^(?:[-—/]*|none|no effect\.?)$/i.test(tx) ? '' : tx, r = readText(t), num = v => { const s = String(v ?? '').replace(/[,\s]|lv|r-/gi, ''); return /^\d+$/.test(s) ? +s : NaN; }, id = str(o.no, 24).toUpperCase(), er = fxErrors(r.fx).length > 0;
  return { c: { id, n: str(o.name, 80), c: colsOf(o.color), cost: num(o.level), pow: num(o.power), rg: num(o.range), tg: str(o.trait, 160).split(/\s*[/、,]\s*/).filter(Boolean).join('/'), fx: er ? '' : r.fx }, miss: (er ? ['効果コードを作れませんでした'] : r.fxmiss).slice(0, 8).map(x => x.slice(0, 300)), jm: r.miss.slice(0, 8).map(x => x.slice(0, 300)), tx: t, ja: r.ja, meta: { rar: arr(o.rar), set: [id.replace(/-[^-]*$/, '')] }, img: o.img };
}
const FIELD = { n: '名前', c: '色', cost: 'レベル', pow: 'パワー', rg: 'レンジ', tg: '特徴' };
function planImport(text) {
  const j = JSON.parse(text); if (!j || j.app !== 'marveroom' || !Array.isArray(j.cards)) throw new Error('まべるーむ用のブックマークレットのデータではありません');
  const P = { add: [], diff: [], same: 0, fx: [], ja: [], bad: [], all: [] };
  for (const o of j.cards.slice(0, 5000)) {
    if (!o || typeof o !== 'object') continue; const x = fromOfficial(o), c = x.c, e = [...([c.cost, c.pow, c.rg].every(Number.isFinite) ? [] : ['レベル・パワー・レンジが数字ではありません']), ...cardErr(c)]; if (e.length) { P.bad.push(`${c.id} ${c.n}：${e[0]}`); continue; }
    const ex = BY[c.id], E = ENT[c.id]; if (!ex) { P.add.push(x); if (x.miss.length) P.fx.push(x); } else { x.dif = Object.keys(FIELD).filter(k => ex[k] !== c[k]); if (x.dif.length) P.diff.push(x); else P.same++; if (!E.ok && (normFx(ex.fx) !== normFx(c.fx) || canon(E.miss || []) !== canon(x.miss))) { x.keep = true; if (x.miss.length) P.fx.push(x); } }
    /* 手で直した訳（ok のカード）は、公式の文が変わらないかぎり残す */
    x.jaKeep = !!(E?.ja && E.ok && (E.tx || '') === x.tx); if (x.jm.length && !x.jaKeep) P.ja.push(x); P.all.push(x);
  }
  if (!P.all.length && !P.bad.length) throw new Error('カードが入っていません'); return P;
}
async function applyImport(P, fix) {
  let pics = 0, ng = 0; const put = (c, x) => putCard(c, { ok: undefined, miss: x.miss.length ? x.miss : undefined });
  for (const x of P.add) put(x.c, x); for (const x of P.diff) if (fix) put({ ...x.c, fx: BY[x.c.id].fx }, x);
  for (const x of P.all) if (x.keep) put({ ...(fix ? x.c : BY[x.c.id]), fx: x.c.fx }, x); // 手で直していない効果は、いまの読み取り方に合わせて新しくする
  for (const x of P.all) {
    const id = x.c.id, m = ENT[id], u = (a = [], b) => [...new Set([...a, ...b])]; setEnt(id, { ...m, tx: x.tx || m.tx, ...(x.jaKeep ? {} : { ja: x.ja || m.ja, jm: x.jm.length ? x.jm : undefined }), rar: u(m.rar, x.meta.rar), set: u(m.set, x.meta.set) });
    const g = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof x.img === 'string' ? x.img : ''); if (g) try { if (await putImg(id, new Blob([Uint8Array.from(atob(g[2]), c => c.charCodeAt(0))], { type: g[1] }))) pics++; } catch { ng++; }
  }
  saveDR(); buildDB(); return { pics, ng };
}
const needCheck = () => Object.entries(ENT).filter(([, v]) => v.miss?.length);
/* 取り込みの画面（取り込み / 書き出し の中） */
const officialH = () => `<div class="box"><h3 class="mb6">公式のカードリストから取り込む</h3><ol class="ol"><li>「ブックマークレットをコピー」を押し、ブラウザのブックマーク（お気に入り）のURL欄に貼り付けて保存します。最初の1回だけです。</li><li><a href="https://www.marvelherorush.com/en/cards" target="_blank" rel="noopener">公式のカードリスト（英語）</a>を開き、カードが並んだら、そのブックマークを押します。</li><li>出てきた画面でカードを集め、ファイルに保存して、下の欄に入れます。日本語訳は、取り込む時に自動で付きます。</li></ol>
<button type="button" id="iobm">ブックマークレットをコピー</button><label>コピーした内容を貼り付け<textarea id="o-t" rows="3" spellcheck="false"></textarea></label><label>または、保存したファイル<input type="file" id="o-f" accept=".json,application/json"></label><button type="button" class="hot" id="ioread">中身を確認する</button></div>`;
async function readOfficial(b) {
  const f = $('#o-f').files[0]; let P; b.disabled = true;
  try { const t = f ? await f.text() : $('#o-t').value.trim(); if (!t) throw new Error('貼り付けるか、ファイルを選んでください'); P = planImport(t); } catch (e) { return toast(e instanceof SyntaxError ? 'データが途中で切れているか、形がちがいます' : e.message); } finally { b.disabled = false; }
  const li = (h, L) => (L.length ? `<b>${h}（${L.length}）</b><div class="mute fs13">${L.slice(0, 40).join('<br>')}${L.length > 40 ? '<br>ほか' : ''}</div>` : ''), nm = x => esc(`${x.c.id} ${x.c.n}`), ims = P.all.filter(x => x.img).length, val = (k, c) => (k === 'c' ? colN(c.c) : c[k] || (c[k] === 0 ? 0 : 'なし'));
  openDlg(`<h3>取り込む内容</h3><p>新しいカード<b>${P.add.length}</b>・登録ずみと同じ<b>${P.same}</b>・ちがいあり<b>${P.diff.length}</b>${ims ? `・画像<b>${ims}</b>枚` : ''}<br>日本語訳：<b>${P.all.length - P.ja.length}</b> / ${P.all.length}種類が自動で完成</p>${li('新しいカード', P.add.map(nm))}${li('登録ずみとちがうところ', P.diff.map(x => `${nm(x)}：${x.dif.map(k => esc(`${FIELD[k]} ${val(k, BY[x.c.id])}→${val(k, x.c)}`)).join('、')}`))}${P.diff.length ? '<label class="ckl"><input type="checkbox" id="o-x" checked>公式の内容に合わせる</label>' : ''}${li('日本語訳の確認が必要', P.ja.map(nm))}${li('対戦中に手動で補う効果があるカード', P.fx.map(nm))}${li('取り込めないカード', P.bad.map(esc))}<div class="row"><button type="button" class="hot" id="o-ok">取り込む</button><button value="x">やめる</button></div>`);
  $('#o-ok').onclick = async e => {
    e.target.disabled = true; e.target.textContent = '取り込んでいます…'; const r = await applyImport(P, $('#o-x')?.checked), nc = needCheck().length, nj = jaTodo().length; adminDraw();
    openDlg(`<p>この端末の下書きに取り込みました。新しいカードは${P.add.length}種類${r.pics ? `、新しい画像は${r.pics}枚` : ''}です。</p>${drN() ? '<p>公開すると、スマホやほかの人のアプリにも届きます。</p>' : '<p>公開中の内容と同じなので、公開しなくて大丈夫です。</p>'}${r.ng ? `<p>画像${r.ng}枚は、この端末の空きが足りないなどで保存できませんでした。</p>` : ''}${nj ? `<p>日本語訳の確認が必要なカードが${nj}種類あります。「点検」から直せます。</p>` : ''}${nc ? `<p>対戦中に手動で補う効果があるカードが${nc}種類あります。</p>` : ''}<div class="row">${drN() ? '<button type="button" class="hot" id="o-pub">マスタに公開</button>' : ''}<button value="x">閉じる</button></div>`);
    if ($('#o-pub')) $('#o-pub').onclick = publish;
  };
}

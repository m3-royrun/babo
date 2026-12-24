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
  box.append(el('b', 'まべるーむ カード取り込み v3', 'display:block;font-size:17px')); document.body.append(box);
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
          var id = c.no + '|' + c.rar; if (!map[id]) { map[id] = Object.assign(c, { rar: c.rar ? [c.rar] : [] }); }
        }
      }
      } catch (e) { trouble = e.message; }
      if (stop) { say('やめました。'); menu(); return; }
      var A = Object.values(map), bad = 0, why = ''; if (!A.length) { throw new Error(trouble || 'カードが見つかりませんでした'); }
      if (pic.checked) {
        for (var q = 0; q < A.length && !stop; q++) { say('画像を入れています… ' + (q + 1) + ' / ' + A.length + (bad ? '（失敗' + bad + '）' : '')); try { A[q].img = await shrink(A[q].src); } catch (e) { bad++; why = e.message; if (bad > 5 && bad === q + 1) { break; } } }
      }
      if (stop) { say('やめました。'); menu(); return; }
      A.forEach(function (o) { delete o.src; }); A.sort(function (a, b) { return a.no < b.no ? -1 : a.no > b.no ? 1 : 0; }); count = A.length; out = JSON.stringify({ app: 'marveroom', v: 2, at: new Date().toISOString(), cards: A });
      say(count + '枚を集めました（' + (out.length / 1048576).toFixed(1) + 'MB・画像' + A.filter(function (o) { return o.img; }).length + '枚・ラッシュポイントなど' + skip + '件はのぞきました' + (miss ? '・開けなかったカード' + miss + '件' : '') + '）。ファイルに保存して、まべるーむの管理者用で取り込んでください。');
      if (trouble) { msg.append(el('div', '途中で止まりました（' + trouble + '）。ここまでの分は、このまま取り込めます。', 'margin-top:8px;font-size:13px;font-weight:bold;color:#b3121b')); }
      if (bad) { msg.append(el('div', '画像は公式サイトの都合で入れられないことがあります（' + why + '）。カードの文と日本語訳は、このまま取り込めます。', 'margin-top:8px;font-size:13px;background:#f3f3f5;padding:8px;border-radius:8px')); }
      act.replaceChildren(btn('ファイルに保存', true, file), btn('コピー', false, copy), btn('もう一度', false, function () { say(''); menu(); }), shut());
    } catch (e) { say('うまくいきませんでした：' + e.message); menu(); }
  };
  var file = function () { var d = document.createElement('a'), u = URL.createObjectURL(new Blob([out], { type: 'application/json' })); d.href = u; d.download = 'marveroom-cards.json'; document.body.append(d); d.click(); d.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); say('ファイル「marveroom-cards.json」を保存しました。'); };
  var copy = async function () { try { await navigator.clipboard.writeText(out); say(count + '枚をコピーしました。まべるーむに貼り付けてください。'); } catch (e) { say('コピーできませんでした。「ファイルに保存」を使ってください。'); } };
  var menu = function () { act.replaceChildren(btn('カードを集める', true, run), shut()); };
  menu();
}
const bmURL = () => 'javascript:' + encodeURIComponent('(' + mvBookmarklet.toString() + ')();void 0');

/* ---- 取り込み ---- */
const normFx = s => (s || '').split(';').sort().join(';');

const colsOf = v => { const s = String(v ?? '').toLowerCase(), w = { R: 'red', Y: 'yellow', B: 'blue', G: 'green', P: 'purple', O: 'orange' }; return [...COLS].filter(k => s.includes(w[k])).join(''); };
function fromOfficial(o) { // ブックマークレットの1枚 → まべるーむのカード
  const tx = String(o.text ?? '').normalize('NFC').replace(/\r/g, '').replace(/[<>]/g, '').trim().slice(0, 2000), t = /^(?:[-—/]*|none|no effect\.?)$/i.test(tx) ? '' : tx, r = readText(t), ja = t ? String(o.ja ?? '').normalize('NFC').replace(/[<>]/g, '').trim().slice(0, 2000) : '', /* ja：訳を付けたデータ（訳の補足ファイル）ならそれを使う */ num = v => { const s = String(v ?? '').replace(/[,\s]|lv|r-/gi, ''); return /^\d+$/.test(s) ? +s : NaN; }, id = str(o.no, 24).toUpperCase(), er = fxErrors(r.fx).length > 0, fix = typeof o.fx === 'string' && o.fx.length <= 600 && !/[|<>]/.test(o.fx) && !fxErrors(o.fx).length; /* fx：効果コードを付けたデータ（補足ファイル）ならそれを使い、「確かめずみ」にする */
  return { jn: str(o.jn, 80), c: { id, n: str(o.name, 80), c: colsOf(o.color), cost: num(o.level), pow: num(o.power), rg: num(o.range), tg: str(o.trait, 160).split(/\s*[/、,]\s*/).filter(Boolean).join('/'), fx: fix ? o.fx : er ? '' : r.fx }, fix, given: !!ja, miss: (fix ? [] : er ? ['効果コードを作れませんでした'] : r.fxmiss).slice(0, 8).map(x => x.slice(0, 300)), jm: (ja ? [] : r.miss).slice(0, 8).map(x => x.slice(0, 300)), tx: t, ja: ja || r.ja, meta: { rar: arr(o.rar), set: [id.replace(/-[^-]*$/, '')] }, img: o.img };
}
/* 共通の取り込み（card/d-import.js）に渡す、このゲームだけの値 */
const IMP = {
  app: 'marveroom', title: '公式のカードリスト', link: '公式のカードリスト（英語）', url: 'https://www.marvelherorush.com/en/cards',
  open: 'を開き、カードが並んだら、そのブックマークを押します。', save: '出てきた画面でカードを集め、ファイルに保存して、下の欄に入れます。日本語訳は、取り込む時に自動で付きます。',
  field: { n: '名前', c: '色', cost: 'レベル', pow: 'パワー', rg: 'レンジ', tg: '特徴' }, val: (k, c) => (k === 'c' ? colN(c.c) : c[k] || (c[k] === 0 ? 0 : 'なし')),
  bad: c => ([c.cost, c.pow, c.rg].every(Number.isFinite) ? '' : 'レベル・パワー・レンジが数字ではありません'),
  /* 手で直した訳（ok のカード）は、公式の文が変わらないかぎり残す */
  plan(x, E, P) { x.jaKeep = !x.given && !!((E?.ja && E.ok && (E.tx || '') === x.tx) || (x.from && (ENT[x.from].tx || '') === x.tx)); if (x.jm.length && !x.jaKeep) P.ja.push(x); },
  more: (x, m) => ({ ...(x.jn || ENT[x.from]?.jn ? { jn: x.jn || ENT[x.from].jn } : {}), ...(x.fix && { ok: 1 }), ...(!x.jaKeep && { ja: x.ja || m.ja, jm: x.jm.length ? x.jm : undefined }) }),
  head: P => { const n = L => new Set(L.map(x => noOf(x.c.id))).size; return `<br>日本語訳：<b>${n(P.all) - n(P.ja)}</b> / ${n(P.all)}種類が自動で完成`; },
  done: () => (jaTodo().length ? `<p>日本語訳の確認が必要なカードが${jaTodo().length}種類あります。「点検」から直せます。</p>` : ''),
  fxName: '対戦中に手動で補う効果があるカード', fxDone: '対戦中に手動で補う効果があるカードが#種類あります。',
};

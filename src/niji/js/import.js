/* にじるーむ — import.js（管理者用だけ）：公式カード検索の取り込み。ブックマークレット本体、効果文→効果コードの変換、取り込み画面 */

/* ---- ブックマークレット本体（公式の「カード検索」の上で動く） ----
 * この関数を文字にして javascript: の URL にする。改行が消えても動くよう、行コメントは使わず、文は ; で終える。
 * 公式ページのしくみ：全カードのデータがページの中の Vue アプリにあり（filteredCards ＝ いまの検索結果）、1枚は name・cardNo・rarity・cardType・level・power・illustrator・flavorText などを持つ。
 * 色・タグ・限定・効果の項目名はページの見た目からはわからないので、項目名のつづりと中身の形で見つける（見つからなければ画面に出す） */
function njBookmarklet() {
  var OLD = document.getElementById('nj-pick'); if (OLD) { OLD.remove(); return; }
  var PATH = '/products/nijisanji-7colors/card-search', IW = 480, stop = false, out = '', count = 0;
  var box = document.createElement('div'); box.id = 'nj-pick';
  box.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#142044;color:#fff;border-radius:14px;padding:16px;font:15px/1.6 sans-serif;box-shadow:0 6px 30px #000a;text-align:left';
  var el = function (tag, text, css) { var e = document.createElement(tag); if (text) { e.textContent = text; } if (css) { e.style.cssText = css; } return e; };
  var BT = 'min-height:44px;padding:6px 14px;margin:8px 8px 0 0;border:0;border-radius:8px;font:bold 15px sans-serif;cursor:pointer;';
  var btn = function (text, hot, fn) { var b = el('button', text, BT + (hot ? 'background:#7fd8ff;color:#0b1735' : 'background:#33457d;color:#fff')); b.type = 'button'; b.onclick = fn; return b; };
  var msg = el('div', '', 'margin-top:10px'); msg.setAttribute('role', 'status');
  var say = function (t) { msg.textContent = t; };
  box.append(el('b', 'にじるーむ カード取り込み', 'display:block;font-size:17px'));
  document.body.append(box);
  if (location.hostname !== 'www.takaratomy.co.jp' || location.pathname.indexOf(PATH) !== 0) {
    var a = el('a', 'にじなな公式のカード検索を開く', 'color:#7fd8ff;font-weight:bold'); a.href = 'https://www.takaratomy.co.jp' + PATH + '/';
    box.append(el('div', '公式の「カード検索」のページで、もう一度押してください。'), a, el('br'), btn('閉じる', false, function () { box.remove(); }));
    return;
  }
  var isCards = function (v) { return Array.isArray(v) && v.length > 0 && v[0] && typeof v[0] === 'object' && 'cardNo' in v[0]; };
  var look = function (o, name, hits) { if (!o || typeof o !== 'object') { return; } var ks = []; try { ks = Object.keys(o); } catch (e) { return; } ks.forEach(function (k) { var v; try { v = o[k]; } catch (e) { return; } if (v && v.__v_isRef) { try { v = v.value; } catch (e) { return; } } if (isCards(v)) { hits.push({ k: k, v: v }); } }); };
  var scan = function () {
    var hits = [], seen = new Set(), tree = function (vn) { if (!vn || typeof vn !== 'object' || seen.has(vn) || seen.size > 20000) { return; } seen.add(vn); if (vn.component) { comp(vn.component); } if (Array.isArray(vn.children)) { vn.children.forEach(tree); } };
    var comp = function (c) { if (seen.has(c)) { return; } seen.add(c); look(c.setupState, 's', hits); look(c.data, 'd', hits); look(c.props, 'p', hits); ['filteredCards', 'allCards', 'cards', 'cardList'].forEach(function (k) { var v; try { v = c.proxy && c.proxy[k]; } catch (e) { return; } if (isCards(v)) { hits.push({ k: k, v: v }); } }); tree(c.subTree); };
    document.querySelectorAll('*').forEach(function (e) {
      if (e._vnode) { tree(e._vnode); }
      if (e.__vue__) { look(e.__vue__.$data, 'd', hits); ['filteredCards', 'allCards', 'cards'].forEach(function (k) { if (isCards(e.__vue__[k])) { hits.push({ k: k, v: e.__vue__[k] }); } }); }
    });
    return hits;
  };
  var hits = scan(), full = hits.reduce(function (m, h) { return h.v.length > m.length ? h.v : m; }, []), fh = hits.filter(function (h) { return h.k === 'filteredCards'; })[0], now = fh ? fh.v : full;
  if (!full.length) { box.append(el('div', 'カードのデータが見つかりませんでした。検索結果が表示されてから、もう一度押してください。それでもだめなら、公式ページの作りが変わったのかもしれません。'), btn('閉じる', false, function () { box.remove(); })); return; }
  var row = function (type, name, label, on) { var l = el('label', '', 'display:flex;gap:8px;align-items:center;min-height:36px;color:#fff'), i = document.createElement('input'); i.type = type; i.name = name; i.checked = on; i.style.cssText = 'width:20px;height:20px;flex:none;appearance:auto;opacity:1;position:static;margin:0'; l.append(i, el('span', label)); box.append(l); return i; };
  var part = now.length < full.length;
  var all = row('radio', 'nj-r', '全部のカード（' + full.length + '件）', !part);
  row('radio', 'nj-r', part ? 'いまの検索結果だけ（' + now.length + '件）' : 'いまの検索結果だけ（先に公式の検索で絞る）', part).disabled = !part;
  var pic = row('checkbox', 'nj-i', 'カード画像も入れる（自分用・時間がかかります）', true);
  var act = el('div'); box.append(act, msg);
  var str = function (v) { if (v === null || v === undefined) { return ''; } if (Array.isArray(v)) { return v.map(str).filter(Boolean).join('|'); } if (typeof v === 'object') { return str(v.name || v.label || v.title || v.text || v.value || v.url || v.src || ''); } var s = String(v); if (/<[a-z!\/]/i.test(s)) { var d = new DOMParser().parseFromString(s.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n'), 'text/html'); d.querySelectorAll('rt,rp').forEach(function (r) { r.remove(); }); d.querySelectorAll('img').forEach(function (i) { i.replaceWith(i.alt || ''); }); s = d.body.textContent; } return s.trim(); };
  var keysOf = function (L) { var m = {}; L.slice(0, 400).forEach(function (c) { Object.keys(c).forEach(function (k) { m[k] = 1; }); }); return Object.keys(m); };
  var find = function (L) {
    var ks = keysOf(L), used = {}, rate = function (k, re) { var n = 0, h = 0; L.forEach(function (c) { var s = str(c[k]); if (s) { n++; if (re.test(s)) { h++; } } }); return n ? h / n : 0; };
    var by = function (id, name, re, no) { var c = ks.filter(function (k) { return !used[k] && name.test(k) && !(no && no.test(k)) && (!re || rate(k, re) > 0.6); }); if (!c.length && re) { c = ks.filter(function (k) { return !used[k] && !(no && no.test(k)) && rate(k, re) > 0.9; }); } if (c.length) { used[c[0]] = 1; return c[0]; } return ''; };
    ['name', 'cardNo', 'rarity', 'cardType', 'level', 'power', 'illustrator', 'flavorText'].forEach(function (k) { used[k] = 1; });
    var F = {};
    F.kana = by('kana', /kana|ruby|yomi|furigana|reading/i);
    F.cls = by('cls', /class|attribute|zokusei|element/i, /太陽|彗星|月|星|ソル|ルナ|コメット|ステラ|sun|sol|moon|luna|comet|star|stella/i);
    F.color = by('color', /colou?r|iro/i, /^[\s|,、\/・ROYGBIV赤橙黄緑青藍紫]+$/i);
    F.tag = by('tag', /tag|feature|keyword/i);
    F.limit = by('limit', /limit|restrict|gentei|only|condition/i);
    F.text = by('text', /effect|ability|skill|kouka|text|description/i, null, /flavor/i);
    if (!F.text) { F.text = ks.filter(function (k) { return !used[k] && rate(k, /【|SPコール|ライバー|ログ|デッキ/) > 0.6; })[0] || ''; if (F.text) { used[F.text] = 1; } }
    F.set = by('set', /product|series|pack|recorded|release|^set/i);
    return F;
  };
  /* 画像の場所：データに画像の項目はなく、公式は managementNo（パラレルは末尾に S）から thumb/番号.png を組み立てている。画面に出ている絵から前後の文字を読み取り、読めなければ今わかっている場所を使う */
  var DIR = PATH + '/images/card/', seen = Array.from(document.images).map(function (i) { return i.getAttribute('data-src') || i.getAttribute('src') || ''; }), form = null;
  full.slice(0, 200).some(function (c) { var n = str(c.managementNo); if (n) { seen.some(function (s) { var a = s.lastIndexOf('/' + n + '.'); if (a >= 0) { form = [s.slice(0, a + 1), s.slice(a + 1 + n.length)]; } return form; }); } return form; });
  var urlsOf = function (c) {
    var n = encodeURIComponent(str(c.managementNo) || str(c.cardNo)), o = (form ? [form[0] + n + form[1]] : []).concat([DIR + 'thumb/' + n + '.png', DIR + n + '.png']);
    return o.map(function (u) { return new URL(u, location.href).href; }).filter(function (u, k, L) { return L.indexOf(u) === k; });
  };
  var F0 = find(full), JP = { cls: 'クラス', color: '色', tag: 'タグ', limit: '限定', text: '効果' };
  var shrink = async function (u) {
    var r = await fetch(u); if (!r.ok) { throw new Error(r.status); }
    var b = await createImageBitmap(await r.blob()), s = Math.min(1, IW / b.width), v = document.createElement('canvas');
    v.width = Math.round(b.width * s); v.height = Math.round(b.height * s); var x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, v.width, v.height);
    return v.toDataURL('image/jpeg', 0.85);
  };
  var run = async function () {
    var map = {}, skip = 0, bad = 0, wantPic = pic.checked, L = all.checked ? full : now;
    stop = false; act.replaceChildren(btn('やめる', false, function () { stop = true; }));
    try {
      L.forEach(function (c) {
        var raw = str(c.cardNo), m = raw.normalize('NFKC').toUpperCase().match(/NJ-[A-Z0-9]+-\d{2,3}/), type = str(c.cardType).toUpperCase(); if (!m || /COLOR|カラー/.test(type)) { skip++; return; }
        var rar = str(c.rarity), g = function (k) { return F0[k] ? str(c[F0[k]]) : ''; }, id = m[0] + '|' + rar, o = map[id], one = { no: m[0], name: str(c.name), kana: g('kana'), type: type, cls: g('cls'), level: str(c.level), power: str(c.power), color: g('color'), tag: g('tag'), limit: g('limit'), text: g('text'), src: c };
        var add = function (k, v) { String(v || '').split('|').forEach(function (x) { x = x.trim(); if (x && o[k].indexOf(x) < 0) { o[k].push(x); } }); };
        if (!o) { o = map[id] = Object.assign(one, { rar: [], illust: [], set: [] }); }
        add('rar', rar); add('illust', str(c.illustrator)); add('set', g('set') || m[0].split('-')[1]);
      });
      var A = Object.values(map); if (!A.length) { throw new Error('カードが見つかりませんでした'); }
      var why = '';
      if (wantPic) {
        for (var i = 0; i < A.length && !stop; i++) {
          say('画像を入れています… ' + (i + 1) + ' / ' + A.length + (bad ? '（失敗' + bad + '）' : '')); var us = urlsOf(A[i].src);
          for (var q = 0; q < us.length && !A[i].img; q++) { try { A[i].img = await shrink(us[q]); } catch (e) { why = e.message + ' ' + us[q]; } }
          if (!A[i].img) { bad++; if (i > 11 && bad === i + 1) { break; } }
        }
      }
      if (stop) { say('やめました。'); menu(); return; }
      A.forEach(function (o) { delete o.src; }); A.sort(function (a, b) { return a.no < b.no ? -1 : a.no > b.no ? 1 : 0; });
      var lost = Object.keys(JP).filter(function (k) { return !F0[k]; }).map(function (k) { return JP[k]; });
      count = A.length; out = JSON.stringify({ app: 'nijiroom', v: 2, at: new Date().toISOString(), keys: keysOf(full).slice(0, 60), map: F0, cards: A });
      say(count + '枚を集めました（' + (out.length / 1048576).toFixed(1) + 'MB' + (wantPic ? '・画像' + A.filter(function (o) { return o.img; }).length + '枚' : '') + '）。' + (wantPic ? 'ファイルに保存して、' : 'コピーかファイル保存をして、') + 'にじるーむで取り込んでください。' + (lost.length ? '【注意】公式ページから見つけられなかった項目：' + lost.join('・') : ''));
      if (bad) { msg.append(el('div', '画像が入らなかったカードが' + bad + '枚あります。この下の文字をスクショで送ってください：' + why, 'margin-top:8px;font-size:12px;word-break:break-all;background:#0006;padding:8px;border-radius:8px')); }
      done(wantPic);
    } catch (e) { say('うまくいきませんでした：' + e.message); menu(); }
  };
  var file = function () { var d = document.createElement('a'), u = URL.createObjectURL(new Blob([out], { type: 'application/json' })); d.href = u; d.download = 'nijiroom-cards.json'; document.body.append(d); d.click(); d.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); say('ファイル「nijiroom-cards.json」を保存しました。'); };
  var copy = async function () { try { await navigator.clipboard.writeText(out); say(count + '枚をコピーしました。にじるーむに貼り付けてください。'); } catch (e) { say('コピーできませんでした。「ファイルに保存」を使ってください。'); } };
  var shut = function () { return btn('閉じる', false, function () { stop = true; box.remove(); }); };
  var menu = function () { act.replaceChildren(btn('カードを集める', true, run), shut()); };
  var done = function (p) { act.replaceChildren.apply(act, (p ? [] : [btn('コピー', true, copy)]).concat([btn('ファイルに保存', p, file), btn('もう一度', false, function () { say(''); menu(); }), shut()])); };
  menu();
}
const bmURL = () => 'javascript:' + encodeURIComponent('(' + njBookmarklet.toString() + ')();void 0');

/* ---- 効果文 → 効果コード。わからない文は miss に入れて、人が確かめる ---- */
const text2fx = (() => {
  const TAG = { 登場時: 'enter', バトル勝利時: 'win', カラーコール成功時: 'call', タテになった時: 'tate', 起動メイン: 'main', 自分のターン終了時: 'end', 自分のメインフェイズ開始時: 'mstart', 使った時: 'use' };
  /* 「自分のLv2以下の#JKを持つライバー1枚」のような句 → 対象の印（読めなければ null） */
  const FP = [[/^(?:フィールドの|、)/, () => ''], [/^このカード以外の/, () => 'x'], [/^相手の/, () => 'o'], [/^自分の/, () => ''], [/^ヨコの/, () => 'y'], [/^タテの/, () => 't'], [/^(?:Lv|レベル)(\d+)以下の/, m => 'l' + m[1]], [/^(?:Lv|レベル)(\d+)以上の/, m => 'g' + m[1]], [/^(?:Lv|レベル)(\d+)の/, m => 'e' + m[1]], [/^パワー(\d+)以下の/, m => 'p' + m[1]], [/^パワー(\d+)以上の/, m => 'q' + m[1]], [/^(?:このカードと)?同じ#を[持も]つ/, () => 's'], [/^((?:#[^#をか「」、]+か?)+)を[持も]つ/, m => '#' + m[1].split('#').map(t => nk(t.replace(/か$/, ''))).filter(Boolean).join('|')], [/^「([^」]+)」以外の/, m => '~' + nk(m[1])], [/^((?:「[^」]+」(?:か|または)?)+)の/, m => '=' + [...m[1].matchAll(/「([^」]+)」/g)].map(x => nk(x[1])).join('|')]];
  function F(s, any) { // any：種別（ライバーなど）がなくてもよい
    if (s === 'このカード') return 'me'; if (/^(?:選んだ|その|この)(?:カード|ライバー)$/.test(s)) return 'it';
    const out = []; let go = true; while (go) { go = false; for (const [re, f] of FP) { const m = re.exec(s); if (m) { const v = f(m); if (v) out.push(v); s = s.slice(m[0].length); go = true; break; } } }
    const m = /^(ライバー|イベント|ステージ|カード)?(?:(すべて)|(\d+)枚(まで)?)?$/.exec(s); if (!m || (!m[1] && !any)) return null;
    if (m[1] === 'カード') out.push('kA'); if (m[1] === 'イベント') out.push('kE'); if (m[1] === 'ステージ') out.push('kS'); if (m[2]) out.push('a'); if (m[4] || +m[3] > 1) out.push('n' + m[3]); return out.join('.');
  }
  const f = (a, s, n = '', q = '') => { const x = F(s); return x === null ? null : a + (x ? `[${x}]` : '') + n + q; }, add = (x, y) => [x, y].filter(Boolean).join('.');
  const q = s => (s ? '?' : '');
  const C = [[/^(?:自分の)?ログ(?:のカード)?が(\d+)枚以上(?:の|ある)?場合、/, m => 'glog' + m[1]], [/^自分のにじエリアのカラーカードが(\d+)枚以上(?:の|ある)?場合、/, m => 'niji' + m[1]], [/^相手のにじエリアのカラーカードが(\d+)枚以上(?:の|ある)?場合、/, m => 'oniji' + m[1]], [/^相手の(?:カラーラインの)?カラーカードがすべて表の場合、/, () => 'allup'], [/^(?:このカードの)?下(?:に|の)カードが(\d+)枚以上(?:の|ある)?場合、/, m => 'under' + m[1]], [/^このカードが(?:この)?ターン(?:中)?に?登場し(?:た|ている|ていた)場合、/, () => 'fresh'], [/^このカードが、?このターン(?:中)?に?登場し(?:た|ている|ていた)場合、/, () => 'fresh'], [/^このカードがヨコの場合、/, () => 'y'], [/^このカードがタテの場合、/, () => 't'], [/^(自分|相手)の(.+?)が(?:(\d+)枚以上)?いる場合、/, m => { const x = F(m[2]); return x === null ? null : (m[1] === '自分' ? 'own' : 'opp') + (x ? `[${x}]` : '') + (m[3] || ''); }], [/^(?:自分の)?手札が(\d+)枚以下の場合、/, m => 'handmax' + m[1]], [/^(?:自分の)?手札が0枚の場合、/, () => 'handmax0'], [/^自分のログにライバーの、?((?:「[^」]+」と?)+)がある場合、/, m => [...m[1].matchAll(/「([^」]+)」/g)].map(x => `inlog[=${nk(x[1])}]`).join('&')]];
  const T = [[/^(?:このカードが)?バトルによってログに置かれた時、/, () => 'lost'], [/^フィールドのこのカードが自分の効果によってログに置かれた時、/, () => 'sac'], [/^(?:自分の)(.+?)が(?:バトルに)?勝利した(?:時|場合)、(?:そのターン中、)?/, m => ['owin', m[1]]], [/^自分の(.+?)が登場した時、/, m => ['oenter', m[1]]], [/^自分の(.+?)がカラーコール(?:に)?成功した時、/, m => ['ocall', m[1]]], [/^自分の(.+?)がバトルによってログに置かれた時、/, m => ['olost', m[1]]], [/^(「[^」]+」以外の)?自分の(.+?)が攻撃された時、/, m => ['atkd', (m[1] || '') + m[2]]], [/^相手が(?:初めて)?カラーコールした時、/, () => 'opcall'], [/^このカードが攻撃した時、/, () => 'atk'], [/^(登場|バトル勝利|カラーコール成功|タテになった)時[、:]/, m => TAG[m[1] + '時']]];
  const A = [
    [/^(?:このターン中、)?(.+?)のパワー([+-]\d+)(?:する|される)?$/, m => f('pow', m[1], String(+m[2]))],
    [/^(?:このターン中、)?(.+?)のパワーを(?:ヨコにした|ログに置いた|タテにした|選んだ)(?:カード|ライバー)のパワー分\+する$/, m => f('powlast', m[1])], [/^(?:このターン中、)?(.+?)はすべての色を得る$/, m => f('allc', m[1])], [/^(?:このターン中、)?(.+?)はカラーコールできない$/, m => f('nocall', m[1])], [/^(?:このターン中、)?(.+?)は(?:攻撃|アタック)できない$/, m => f('noatk', m[1])],
    [/^(?:このターン中、)?(このカードは)?相手の効果によってログに置かれない$/, () => 'safe[me]'], [/^(.+?)は、?次の相手のスタートフェイズにタテにならない$/, m => f('nostand', m[1])],
    [/^このカードをログに置(?:く|い(ても|てもよい))/, m => 'selflog' + q(m[1])], [/^ヨコのこのカードをログに置いてもよい$/, () => 'y/selflog?'],
    [/^相手のライバーをすべてログに置く$/, () => 'log[o.a]'], [/^ライバー(?:を)?すべて(?:を)?ログに置く$/, () => 'log[o.a],log[a]'], [/^(?!.*(?:手札|デッキ|下のカード))(.+?)を(?:選び、)?ログに置(く|いてもよい)$/, m => f('log', m[1], '', q(m[2] !== 'く'))],
    [/^(.+?)を(?:選び、)?ヨコに(する|してもよい)$/, m => f('yoko', m[1], '', q(m[2] !== 'する'))], [/^(.+?)を(?:選び、)?タテに(する|してもよい)$/, m => f('tate', m[1], '', q(m[2] !== 'する'))],
    [/^(?!.*(?:ログ|デッキ))(.+?)を手札に戻(す|してもよい)$/, m => f('hand', m[1], '', q(m[2] !== 'す'))], [/^(.+?)をセットエリアに置く$/, m => f('set', m[1])], [/^(?!.*(?:ログ|手札|この下|下のカード))((?:自分|相手)の.*?ライバー.*?)をデッキの下に置(く|いてもよい)$/, m => f('bottom', m[1], '', q(m[2] !== 'く'))],
    [/^(?:自分は)?カード(\d+)枚を引(く|いてもよい)$/, m => 'draw' + m[1] + q(m[2] !== 'く')], [/^(?:自分は)?(?:カードを)?(\d+)枚引(く|いてもよい)$/, m => 'draw' + m[1] + q(m[2] !== 'く')], [/^(?:自分の)?手札が(\d+)枚になるように(?:カードを)?引く$/, m => 'drawto' + m[1]], [/^(?:自分の)?手札が(\d+)枚になるまで(?:カードを)?引く$/, m => 'drawto' + m[1]],
    [/^自分の手札(\d+)枚をログに置(く|いてもよい)$/, m => 'disc' + m[1] + q(m[2] !== 'く')], [/^自分の手札(\d+)枚をデッキの上に置(く|いてもよい)$/, m => 'topdeck' + m[1] + q(m[2] !== 'く')], [/^自分の手札(\d+)枚をデッキの下に置(く|いてもよい)$/, m => 'bothand' + m[1] + q(m[2] !== 'く')], [/^自分の手札(\d+)枚をこのカードの下に置(く|いてもよい)$/, m => 'underhand' + m[1] + q(m[2] !== 'く')], [/^相手は(?:相手の|自分の)?手札(\d+)枚をログに置く$/, m => 'odisc' + m[1]],
    [/^自分のデッキの上から(\d+)枚をログに置(く|いてもよい)$/, m => 'mill' + m[1] + q(m[2] !== 'く')], [/^相手のデッキの上から(\d+)枚をログに置く$/, m => 'omill' + m[1]], [/^自分のデッキの上から(\d+)枚をこのカードの下に置(く|いてもよい)$/, m => 'underdeck' + m[1] + q(m[2] !== 'く')],
    [/^(?:そのカード|そのライバー|選んだカード)を?このカードの下に置(く|いてもよい)$/, m => 'underlost' + q(m[1] !== 'く')], [/^このカードの下のカードを?すべて(?:を)?(?:好きな順番で)?デッキの下に置(く|いてもよい)$/, m => 'underbot' + q(m[1] !== 'く')], [/^このカードと(?:このカードの)?下のカード(?:を)?(?:すべて)?(?:を)?(?:好きな順番で)?デッキの下に置(く|いてもよい)$/, m => 'selfbot' + q(m[1] !== 'く')],
    [/^相手の(?:裏の)?カラーカード(\d+)枚を表に(する|してもよい)$/, m => 'flip' + m[1]], [/^自分の(?:裏の)?カラーカード(\d+)枚を表に(する|してもよい|させてもよい)$/, m => 'flipme' + m[1] + q(m[2] !== 'する')], [/^相手に(?:自分|相手)の(?:裏の)?カラーカード(\d+)枚を表にさせる$/, m => 'oflip' + m[1]], [/^相手は(?:自分|相手)の(?:裏の)?カラーカード(\d+)枚を表にする$/, m => 'oflip' + m[1]], [/^自分の表のカラーカード(\d+)枚を裏に(する|してもよい)$/, m => 'close' + m[1]],
    [/^(?:(?:このカード|そのカード|そのライバー)で)?相手の(裏の)?カラーカード(?:1枚)?にSPコール(する|してもよい)$/, m => 'sp' + (m[1] ? '[u]' : '') + q(m[2] !== 'する')],
    [/^(?:このカードと同じ#を[持も]つ、?)?自分の手札の(.+?)を(?:選び、)?(ヨコで)?登場(?:させる|させても(よい))$/, (m, s) => { const x = F(m[1]); return x === null ? null : `sum[${add(add(x, /^このカードと同じ#/.test(s) ? 's' : ''), m[2] ? 'Y' : '')}]${q(m[3])}`; }], [/^(?:このカードと同じ#を[持も]つ、?)?自分のログの(.+?)を(?:選び、)?(ヨコで)?登場(?:させる|させても(よい))$/, (m, s) => { const x = F(m[1]); return x === null ? null : `sumlog[${add(add(x, /^このカードと同じ#/.test(s) ? 's' : ''), m[2] ? 'Y' : '')}]${q(m[3])}`; }],
    [/^自分のデッキを見て、その中から(.+?)を(ヨコで)?登場させ、デッキをシャッフルする$/, m => { const x = F(m[1]); return x === null ? null : `sumdeck[${add(x, m[2] ? 'Y' : '')}]`; }],
    [/^自分のログの(.+?)を手札に(?:加える|加えても(よい))$/, m => f('rec', m[1], '', q(m[2]))], [/^自分のログの(.+?)を(?:好きな順番で)?デッキの下に(?:置く|[置お]いても(よい))$/, m => f('botlog', m[1], '', q(m[2]))],
    [/^自分のデッキの上から(\d+)枚を見て、その中から(.+?)を公開し、手札に加え、残りを(?:好きな順番で)?デッキの下に置く$/, m => { const x = F(m[2]); return x === null ? null : `look[${x.replace(/\.?n1$/, '')}]${m[1]}`; }], [/^自分のデッキの上から(\d+)枚を見て、その中から(.+?)を(ヨコで)?登場させ(?:てもよい。)?、?残りを(?:好きな順番で)?デッキの下に置く$/, m => { const x = F(m[2]); return x === null ? null : `looksum[${add(x.replace(/\.?n1$/, ''), m[3] ? 'Y' : '')}]${m[1]}`; }],
    [/^自分のログの(.+?)を発動(?:する|しても(よい))(?:。その後、発動したイベントをデッキの下に置く)?$/, m => f('evlog', m[1], '', q(m[2]))], [/^(?:この|その)(?:攻撃|カラーコール|バトル)を中止する$/, () => 'cancel'], [/^(?:自分の)?デッキをシャッフルする$/, () => 'shuffle'], [/^選んだカードのパワーが0以下の場合、ログに置く$/, () => 'zero[it]'],
    [/^自分のデッキの上から1枚を公開し、デッキの下に置く。このターン中、このカードのパワーを公開したライバーのパワー分\+する$/, () => 'revpow']];
  const S = [[/^(?:このカードの)?パワー\+(\d+)(?:する|される)?$/, m => 'P' + m[1]], [/^自分の(.+?)のパワー\+(\d+)(?:する|される)?$/, m => { const x = F(m[1]); return x === null ? null : `AP[${x.replace(/\.?a$/, '')}]${m[2]}`; }], [/^(?:このカードは)?すべての色を(?:得る|持つ)$/, () => 'ALLC'], [/^(?:このカードは)?相手の効果によってログに置かれない$/, () => 'SAFE']];
  const conj = s => s.replace(/引き、/g, '引く。').replace(/に置き、/g, 'に置く。').replace(/(タテ|ヨコ|表|裏)にし、/g, '$1にする。').replace(/登場させ、/g, '登場させる。').replace(/手札に加え、/g, '手札に加える。').replace(/(\+\d+)し、/g, '$1する。').replace(/シャッフルし、(デッキの上)/, 'シャッフルする。自分の$1');
  const try1 = (tb, s) => { for (const [re, g] of tb) { const m = re.exec(s); if (m && m[0].length === s.length) { const v = g(m, s); if (v) return v; } } return null; };
  /* 1つの文（「。」まで）を動きに。「Xすることで、Y」「AしてB」も分けてみる */
  function sent(s, st) {
    s = s.replace(/^また、/, ''); if (!s) return []; const conds = [];
    for (let i = 0; i < 4; i++) { let hit = false; for (const [re, g] of C) { const m = re.exec(s); if (m) { const v = g(m); if (!v) return null; conds.push(...v.split('&')); s = s.slice(m[0].length); hit = true; break; } } if (!hit) break; }
    const tb = st ? S : A, one = try1(tb, s); if (one) return [{ conds, c: one }]; if (st) return null;
    const by = /^(.+?)ことで、(.+)$/.exec(s); if (by) { const a = sent(by[1], st), b = sent(by[2], st); if (a && b) { b[0].link = '/'; a[0].conds.unshift(...conds); return [...a, ...b]; } return null; }
    const cj = conj(s); if (cj !== s) { const L = []; for (const p of cj.split('。').filter(Boolean)) { const r = sent(p.replace(/^そのカード/, '選んだカード'), st); if (!r) return null; L.push(...r); } L[0].conds.unshift(...conds); return L; }
    return null;
  }
  const join = L => L.map((x, i) => (i ? x.link || ',' : '') + (i ? x.conds.map(c => c + '/').join('') : '') + x.c).join('');
  function ability(b) { // 1つの能力 → 効果コードの配列（だめなら null）
    let t = '', tf = '', once = false; const cs = [];
    for (let go = true; go; ) {
      go = false; const m = /^【([^】]+)】/.exec(b); if (!m) break; const k = m[1].replace(/\s/g, ''); b = b.slice(m[0].length); go = true;
      if (/^ブロッカー/.test(k)) return ['BLOCK', ...(b ? ability(b) || ['?'] : [])]; const tr = /^トリガー[::]?([ROYGBIV・、\/()]+)$/.exec(k);
      if (tr) { t = 'tr'; tf = tr[1].replace(/[^ROYGBIV]/g, ''); } else if (TAG[k]) t = TAG[k]; else if (/^ターン1回$/.test(k)) once = true; else if (k === '相手のターン中') cs.push('opturn'); else if (k === '自分のターン中') cs.push('myturn'); else return null;
    }
    if (/^各ターン中、?/.test(b)) { once = true; b = b.replace(/^各ターン中、?/, ''); } if (/、各ターン中1度だけ/.test(b)) { once = true; b = b.replace(/、各ターン中1度だけ/, '、'); }
    for (let i = 0; i < 2 && !t; i++) { for (const [re, g] of T) { const m = re.exec(b); if (m) { const v = g(m); if (Array.isArray(v)) { const x = F(v[1]); if (x === null) return null; t = v[0]; tf = x ? `[${x}]` : ''; } else t = v; b = b.slice(m[0].length); break; } } }
    /* 「代わりに」：条件が合う時だけ数字や向きが変わるもの → 2つに分ける */
    const alt = /^(.+?)。(自分のにじエリアのカラーカードが\d+枚以上の場合、|選んだカードの元々のパワーが(\d+)以上の場合、|すでに相手のセットエリアにカードがある場合、)代わりに(.+?)。?$/.exec(b);
    if (alt) {
      let w = alt[1], y = alt[4]; if (/^すでに/.test(alt[2])) b = w;
      else if (alt[3]) { const p = /^\+?(\d+)(?:する)?$/.exec(y); w = w.replace(/^(?:このカード以外の)?(.+?)を選ぶ。(?:このターン中、)?選んだカードの(パワー\+\d+)(?:する)?$/, (a, o, v) => `このターン中、${/^このカード以外の/.test(a) ? 'このカード以外の' : ''}${o}の${v}`); const L = p && sent(w, false); if (!L || L.length !== 1) return null; return [`${t}${tf}${once ? '!' : ''}:${cs.length ? cs.join('&') + '>' : ''}${L[0].c}^${alt[3]}:${p[1]}`]; }
      else {
        let z = null; const lv = /^(?:Lv|レベル)(\d+)以下を選ぶ$/.exec(y); if (lv) z = w.replace(/(?:Lv|レベル)\d+以下/, `Lv${lv[1]}以下`); if (/^タテで登場させてもよい$/.test(y)) z = w.replace('ヨコで登場', '登場'); if (!z || !t) return null;
        const a = sent(w), k = sent(z), n = /(\d+)枚/.exec(alt[2])[1]; return a && k ? [`${t}${tf}${once ? '!' : ''}:${[...cs, '!niji' + n].join('&')}>${join(a)}`, `${t}${tf}${once ? '!' : ''}:${[...cs, 'niji' + n].join('&')}>${join(k)}`] : null;
      }
    }
    b = b.replace(/。$/, ''); const whole = t && try1(A, b); let L = [];
    if (whole) L = [{ conds: [], c: whole }];
    else for (let p of b.split('。').filter(Boolean)) {
      let link = ','; if (/^(?:こう|そう)した場合、/.test(p)) { link = '/'; p = p.replace(/^(?:こう|そう)した場合、/, ''); } p = p.replace(/^その後、/, '');
      const sel = /^(.+?)を選び、(ヨコに|タテに)/.exec(p); if (sel) p = p.replace(/を選び、/, 'を');
      const r = sent(p, !t); if (!r || !r.length) return null; r[0].link = link; L.push(...r);
    }
    if (!L.length) return null; if (!t) return L.map(x => ([...cs, ...x.conds].length ? [...cs, ...x.conds].join('&') + '>' : '') + x.c);
    const head = [...cs, ...L[0].conds]; L[0].conds = []; return [`${t}${tf}${once ? '!' : ''}:${head.length ? head.join('&') + '>' : ''}${join(L)}`];
  }
  return (text, kind) => {
    let src = String(text || '').normalize('NFKC').replace(/[−‐–—―](?=\d)/g, '-').replace(/[{}｛｝]/g, '').replace(/＃/g, '#').replace(/[ \t　]+/g, '');
    for (let i = 0; i < 3; i++) src = src.replace(/\((?![ROYGBIV]\))[^()]*\)/g, '');
    src = src.replace(/\(([ROYGBIV])\)/g, '$1').replace(/^(登場時|バトル勝利時|カラーコール成功時|タテになった時|起動メイン|ターン1回|自分のターン中|相手のターン中|自分のターン終了時|自分のメインフェイズ開始時|ブロッカー|トリガー:[ROYGBIV・]+)(?::|$)/gm, '【$1】').replace(/】(ターン1回|起動メイン):/g, '】【$1】');
    src = src.replace(/([^\n■●】])(【(?:トリガー|登場時|バトル勝利時|起動メイン|カラーコール成功時|タテになった時))/g, '$1\n$2');
    const fx = [], miss = [];
    for (const b of src.split(/[■●\n]/).map(x => x.trim()).filter(x => x && !/^(?:効果なし|なし|-|―)/.test(x))) {
      let r = null; try { r = ability((kind === 'E' && !/^【/.test(b) ? '【使った時】' : '') + b); } catch (e) { r = null; }
      if (r && !r.includes('?') && !fxErrors(r.join(';')).length) fx.push(...r); else miss.push(b);
    }
    return { fx: fx.join(';'), miss };
  };
})();
const normFx = s => (s || '').split(';').sort().join(';');
/* ---- 取り込み ---- */

const clsOf = v => { const s = String(v ?? '').replace(/彗星|コメット|comet/gi, 'ⓒ'); return [['S', /太陽|ソル|sol|sun/i], ['L', /月|ルナ|luna|moon/i], ['C', /ⓒ/], ['T', /星|ステラ|stella|star/i]].filter(([, r]) => r.test(s)).map(x => x[0]).join('').slice(0, 2); };
const colsOf = v => { const s = String(v ?? '').normalize('NFKC'), w = { red: 'R', orange: 'O', yellow: 'Y', green: 'G', blue: 'B', indigo: 'I', violet: 'V', purple: 'V' }; let t = s; for (const [k, c] of Object.entries(w)) t = t.replace(new RegExp(k, 'gi'), c); for (const [c, k] of Object.entries(COLN)) t = t.replaceAll(k, c); return [...COLS7].filter(c => t.toUpperCase().includes(c)).join(''); };
const none = v => (/^(?:[-ー－―‐]*|なし|無し|null)$/.test(v) ? '' : v);
function fromOfficial(o) { // ブックマークレットの1枚 → にじるーむのカード
  const ty = str(o.type, 20).toUpperCase(), k = /CHANNEL|チャンネル/.test(ty) ? 'C' : /LIVER|ライバー/.test(ty) ? 'L' : /EVENT|イベント/.test(ty) ? 'E' : /STAGE|ステージ/.test(ty) ? 'S' : '', tx = String(o.text ?? '').normalize('NFC').replace(/\r/g, '').replace(/\|/g, '\n').trim().slice(0, 1500), r = text2fx(none(tx), k);
  const num = v => { const s = String(v ?? '').normalize('NFKC').replace(/[,\s]|lv/gi, ''); return /^\d+$/.test(s) ? +s : NaN; }, id = str(o.no, 16).toUpperCase(), rar = arr(o.rar);
  const c = { id, n: str(o.name, 40), k, c: clsOf(str(o.cls, 40)), cost: k === 'C' ? 0 : num(o.level), pow: k === 'L' ? num(o.power) : 0, cl: k === 'L' ? colsOf(o.color) : '', tg: str(String(o.tag ?? '').replace(/[|#＃,、\s\/]+/g, ' '), 120), lim: none(str(o.limit, 80).replace(/^限定[：:\s]*/, '')), io: rar.some(x => /^IO/i.test(x)) ? 1 : 0, fx: r.fx }, miss = r.miss.slice(0, 8).map(x => x.slice(0, 200));
  return { c, miss, tx: none(tx), meta: { kana: str(o.kana, 60), rar, set: arr(o.set), il: arr(o.illust) }, img: o.img };
}
/* 共通の取り込み（card/d-import.js）に渡す、このゲームだけの値 */
const IMP = {
  app: 'nijiroom', title: '公式のカード検索', link: '公式のカード検索', url: 'https://www.takaratomy.co.jp/products/nijisanji-7colors/card-search/',
  open: 'を開き、カードが並んだら、そのブックマークを押します。', save: '出てきた画面でカードを集め、コピーかファイル保存をして、下の欄に入れます。',
  field: { n: '名前', k: '種類', c: 'クラス', cost: 'レベル', pow: 'パワー', cl: '色', tg: 'タグ', lim: '限定', io: 'IRIS ONE' }, val: (k, c) => (k === 'k' ? KINDN[c.k] : k === 'c' ? clsN(c.c) : k === 'io' ? (c.io ? 'はい' : 'いいえ') : c[k] || (c[k] === 0 ? 0 : 'なし')),
  bad: c => (Number.isFinite(c.cost) && Number.isFinite(c.pow) ? '' : 'レベルかパワーが数字ではありません'),
  head({ j }) { const L = j.map && typeof j.map === 'object' ? Object.entries({ cls: 'クラス', color: '色', tag: 'タグ', limit: '限定', text: '効果' }).filter(([k]) => !j.map[k]).map(x => x[1]) : []; return L.length ? `</p><p class="bad">公式ページから見つけられなかった項目：${L.join('・')}</p><p class="mute fs13">ページにあった項目名：${esc(arr(j.keys).join('、'))}` : ''; },
};

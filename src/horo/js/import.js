/* 公式カードリストの取り込み：ブックマークレット本体、効果文→効果コードの変換、取り込み画面 */

/* ---- ブックマークレット本体（公式カードリストの上で動く） ----
 * この関数を文字にして javascript: の URL にする。改行が消えても動くよう、行コメントは使わず、文は ; で終える。
 * 公式ページのしくみ：1枚 = li.hb_card_item、くわしい中身はその中の template。ページは ?page=N（最後を超えると最後のページが返る） */
function hbBookmarklet() {
  var OLD = document.getElementById('hb-pick'); if (OLD) { OLD.remove(); return; }
  var PATH = '/products/horobeat-cardgame/cardlist/', IW = 480, stop = false, out = '', count = 0;
  var box = document.createElement('div'); box.id = 'hb-pick';
  box.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));background:#34264a;color:#fff7f0;border-radius:14px;padding:16px;font:15px/1.6 sans-serif;box-shadow:0 6px 30px #000a;text-align:left';
  var el = function (tag, text, css) { var e = document.createElement(tag); if (text) { e.textContent = text; } if (css) { e.style.cssText = css; } return e; };
  var BT = 'min-height:44px;padding:6px 14px;margin:8px 8px 0 0;border:0;border-radius:8px;font:bold 15px sans-serif;cursor:pointer;';
  var btn = function (text, hot, fn) { var b = el('button', text, BT + (hot ? 'background:#ffb0c0;color:#3a1024' : 'background:#59467a;color:#fff')); b.type = 'button'; b.onclick = fn; return b; };
  var msg = el('div', '', 'margin-top:10px'); msg.setAttribute('role', 'status');
  var say = function (t) { msg.textContent = t; };
  box.append(el('b', 'ほろるーむ カード取り込み', 'display:block;font-size:17px'));
  document.body.append(box);
  if (location.hostname !== 'www.takaratomy.co.jp' || location.pathname.indexOf(PATH) !== 0) {
    var a = el('a', 'ホロビート公式カードリストを開く', 'color:#ffb0c0;font-weight:bold'); a.href = 'https://www.takaratomy.co.jp' + PATH;
    box.append(el('div', '公式カードリストのページで、もう一度押してください。'), a, el('br'), btn('閉じる', false, function () { box.remove(); }));
    return;
  }
  var row = function (type, name, label, on) { var l = el('label', '', 'display:flex;gap:8px;align-items:center;min-height:36px;color:#fff7f0'), i = document.createElement('input'); i.type = type; i.name = name; i.checked = on; i.style.cssText = 'width:20px;height:20px;flex:none;appearance:auto;opacity:1;position:static;margin:0'; l.append(i, el('span', label)); box.append(l); return i; };
  var q = new URLSearchParams(location.search); q.delete('page');
  var filtered = Array.from(q.values()).some(function (v) { return v && v !== 'all'; });
  var all = row('radio', 'hb-r', '全部のカード', !filtered);
  row('radio', 'hb-r', filtered ? 'いまの検索結果だけ' : 'いまの検索結果だけ（先に公式の検索で絞る）', filtered).disabled = !filtered;
  var pic = row('checkbox', 'hb-i', 'カード画像も入れる（自分用・時間がかかります）', false);
  var act = el('div'); box.append(act, msg);
  var text = function (n) { return n ? n.textContent.replace(/\s+/g, ' ').trim() : ''; };
  var kana = function (n) { var c = n.cloneNode(true); c.querySelectorAll('ruby').forEach(function (r) { r.textContent = r.getAttribute('data-ruby') || text(r.querySelector('rt')); }); return text(c); };
  var plain = function (n) { var c = n.cloneNode(true); c.querySelectorAll('rt,rp').forEach(function (r) { r.remove(); }); c.querySelectorAll('img').forEach(function (i) { i.replaceWith(i.alt || ''); }); return c.textContent.replace(/\s*\n\s*/g, '').trim(); };
  var RANK = ['C', 'UC', 'R', 'SR', 'DR', 'SEC'], rank = function (r) { var i = RANK.indexOf(r); return i < 0 ? 9 : i; };
  var read = function (li) {
    var img = li.querySelector('img'), t = li.querySelector('template'); if (!img || !t) { return null; }
    var src = img.getAttribute('data-src') || img.getAttribute('src') || '', m = src.match(/([a-z]+\d*)-(\d{3})(?:-([a-z]+))?[^\/]*$/i); if (!m) { return null; }
    var c = t.content, ttl = c.querySelector('.js-hb-card-ttl'), g = {}, body = '';
    c.querySelectorAll('.hb_cardlist_detail_item').forEach(function (d) { var k = d.querySelector('dt'), v = d.querySelector('dd'); if (k && v) { g[plain(k)] = plain(v); } });
    c.querySelectorAll('.hb_cardlist_detail_txt_item').forEach(function (d) { var h = d.querySelector('h3'); if (h && plain(h).indexOf('能力') >= 0) { body = Array.from(d.querySelectorAll('p')).map(plain).join(''); } });
    return { key: src.split('/').pop(), src: new URL(src, location.href).href, no: (m[1] + '-' + m[2]).toUpperCase(), name: ttl ? plain(ttl) : img.alt, kana: ttl ? kana(ttl) : '', type: g['カードタイプ'] || '', color: g['色'] || '', cost: g['コスト'] || '', power: g['パワー'] || g['ワザのパワー'] || '', boost: g['ブースト'] || '', race: g['種族'] || '', keyword: g['キーワード能力'] || '', trigger: g['トリガー'] || '', text: body, rar: g['レアリティ'] || (m[3] || '').toUpperCase(), illust: g['イラストレーター'] || '', set: g['収録先'] || '' };
  };
  var shrink = async function (u) {
    var r = await fetch(u); if (!r.ok) { throw new Error(r.status); }
    var b = await createImageBitmap(await r.blob()), s = Math.min(1, IW / b.width), v = document.createElement('canvas');
    v.width = Math.round(b.width * s); v.height = Math.round(b.height * s); var x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, v.width, v.height);
    return v.toDataURL('image/jpeg', 0.85);
  };
  var run = async function () {
    var seen = {}, map = {}, prm = new URLSearchParams(all.checked ? '' : q.toString()), wantPic = pic.checked, bad = 0;
    stop = false; act.replaceChildren(btn('やめる', false, function () { stop = true; }));
    try {
      for (var n = 1; n <= 200 && !stop; n++) {
        say(n + 'ページ目を読んでいます…（' + Object.keys(map).length + '種類）'); prm.set('page', n);
        var r = await fetch(PATH + '?' + prm.toString()); if (!r.ok) { throw new Error('公式ページを読めませんでした（' + r.status + '）'); }
        var fresh = 0; new DOMParser().parseFromString(await r.text(), 'text/html').querySelectorAll('li.hb_card_item').forEach(function (li) {
          var c = read(li); if (!c || seen[c.key]) { return; } seen[c.key] = 1; fresh++;
          var o = map[c.no], add = function (k, v) { if (v && o[k].indexOf(v) < 0) { o[k].push(v); } };
          if (!o) { o = map[c.no] = Object.assign({}, c, { rar: [], illust: [], set: [], rk: rank(c.rar) }); } else if (rank(c.rar) < o.rk) { o.rk = rank(c.rar); o.src = c.src; }
          add('rar', c.rar); add('illust', c.illust); add('set', c.set);
        });
        if (!fresh) { break; }
      }
      var L = Object.values(map); if (!L.length && !stop) { throw new Error('カードが見つかりませんでした。公式ページの作りが変わったのかもしれません'); }
      if (wantPic) { for (var i = 0; i < L.length && !stop; i++) { say('画像を入れています… ' + (i + 1) + ' / ' + L.length); try { L[i].img = await shrink(L[i].src); } catch (e) { bad++; } } }
      if (stop) { say('やめました。'); menu(); return; }
      L.forEach(function (o) { delete o.key; delete o.src; delete o.rk; }); L.sort(function (a, b) { return a.no < b.no ? -1 : 1; });
      count = L.length; out = JSON.stringify({ app: 'hororoom', v: 1, at: new Date().toISOString(), cards: L });
      say(count + '種類を集めました（' + (out.length / 1048576).toFixed(1) + 'MB' + (bad ? '・画像の失敗' + bad + '枚' : '') + '）。' + (wantPic ? 'ファイルに保存して、' : 'コピーかファイル保存をして、') + 'ほろるーむで取り込んでください。');
      done(wantPic);
    } catch (e) { say('うまくいきませんでした：' + e.message); menu(); }
  };
  var file = function () { var d = document.createElement('a'), u = URL.createObjectURL(new Blob([out], { type: 'application/json' })); d.href = u; d.download = 'hororoom-cards.json'; document.body.append(d); d.click(); d.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); say('ファイル「hororoom-cards.json」を保存しました。'); };
  var copy = async function () { try { await navigator.clipboard.writeText(out); say(count + '種類をコピーしました。ほろるーむに貼り付けてください。'); } catch (e) { say('コピーできませんでした。「ファイルに保存」を使ってください。'); } };
  var shut = function () { return btn('閉じる', false, function () { stop = true; box.remove(); }); };
  var menu = function () { act.replaceChildren(btn('カードを集める', true, run), shut()); };
  var done = function (p) { act.replaceChildren.apply(act, (p ? [] : [btn('コピー', true, copy)]).concat([btn('ファイルに保存', p, file), btn('もう一度', false, function () { say(''); menu(); }), shut()])); };
  menu();
}
const bmURL = () => 'javascript:' + encodeURIComponent('(' + hbBookmarklet.toString() + ')();void 0');

/* ---- 効果文 → 効果コード。わからない文は miss に入れて、人が確かめる ---- */
const text2fx = (() => {
  const T = [[/^(このホロビトの|この)?バトルが終わったとき、/, 'end'], [/^このホロビトがダブルオーバービートで出たとき、/, 'dbl'], [/^このホロビトが出たとき、/, 'enter'], [/^(このホロビトが|この)?バトルに勝ったとき、/, 'win'], [/^(このホロビトが|この)?バトルに負けたとき、/, 'lose'], [/^このホロビトのバトルが始まったとき、/, 'start'], [/^このホロビトがダウンしたとき、/, 'downed'], [/^このホロビトが破壊されたとき、/, 'destroyed'], [/^このホロビトがオーバービートされるとき、/, 'over'], [/^このホロビトが《.+?》以外にオーバービートされたとき、/, 'over', 'overdiff'], [/^このホロビトが2つ目のワザを使ったとき、/, 'skilltwo'], [/^このホロビトにブーストを使ったとき、/, 'boost'], [/^このワザを使ったとき、/, 'use'], [/^自分が召喚フェイズを終えたとき、/, 'sumend']];
  const C = [[/^(?:このホロビトが)?第(\d)(?:-(\d))?ラインにいるなら、/, m => 'line' + m[1] + (m[2] ? '-' + m[2] : '')], [/^(?:このホロビトが)?ダウンしていないなら、/, () => 'up'], [/^(?:このホロビトが)?ダウンしているなら、/, () => 'down'], [/^自分のホロビトが(\d+)体以上(?:ラインに出て)?いるなら、/, m => 'own' + m[1]], [/^自分の([赤緑青])のホロビトが(\d+)体以上(?:ラインに出て)?いるなら、/, (m, c) => m[1] === c && 'same' + m[2]], [/^このホロビト[がに]ブーストを使っているなら、/, () => 'boosted'], [/^(?:このホロビトが)?ワザを使って(?:いるなら|いれば)、/, () => 'skilled'], [/^相手のホロビトがワザを使っているなら、/, () => 'oppskill'], [/^(?:このホロビトの)?下にカードが(\d+)枚以上あるなら、/, m => 'under' + m[1]], [/^(?:このホロビトの)?下にカードがないなら、/, () => 'undermax0'], [/^自分のエナゾーンにカードが(\d+)枚以上あるなら、/, m => 'enaall' + m[1]], [/^手札が(\d+)枚以上あるなら、/, m => 'hand' + m[1]], [/^自分にダウンしているハートがあるなら、/, () => 'dheart'], [/^自分の第1-2ラインにいるホロビトの下にあるカードの合計が(\d+)枚以上なら、/, m => 'front' + m[1]], [/^このホロビトの下にあるカードの枚数が、正面のホロビトの下にあるカードの枚数より多いなら、/, () => 'undermore'], [/^自分がこのラウンド先手なら、/, () => 'first'], [/^自分の他のファミリーのホロビトがラインに出ているなら、/, () => 'otherfam']];
  const N = k => m => k + (m[1] || 1), K = k => () => k;
  const A = [[/^(?:自分は)?カードを(\d+)枚引く$/, N('draw')], [/^(?:このホロビトを|それを)回復する$/, K('healself')], [/^自分のホロビトを1体選び、回復する$/, K('healany')], [/^正面のホロビトを回復させ、カードを(\d+)枚引く$/, m => 'healopp;draw' + m[1]], [/^正面のホロビトを回復(?:する|させる)$/, K('healopp')], [/^このホロビトに1ダメージを与える$/, K('dmgself')], [/^相手(?:プレイヤー|のハート)に(\d+)ダメージを与える。ただし、この効果でトドメは刺せない$/, N('hit')], [/^自分のエナを1枚選び、墓地に置く$/, K('enatrash')], [/^手札からコスト(\d+)以下の([赤緑青])のホロビトを1体、ラインに出してもよい$/, (m, c) => m[2] === c && 'playcol' + m[1]], [/^手札からコスト(\d+)以下のファミリーのホロビトを1体、ラインに出してもよい$/, N('playfam')], [/^自分の([赤緑青])のエナを1枚選ぶ。それを未使用にし、このホロビトを回復する$/, (m, c) => m[1] === c && 'enaheal'], [/^自分のホロビトを1体選び、それと位置を入れ替えてもよい$/, K('swapany')], [/^両隣のラインにいる自分のホロビト1体を選び、位置を入れ替えてもよい$/, K('swapadj')], [/^相手のホロビトを1体選び、このホロビトの正面のホロビトと入れ替えてもよい$/, K('swapopp')], [/^相手のホロビトのみがいるラインを1つ選び、そのラインに移動してもよい$/, K('moveopen')], [/^山札の一番上を見る。そのカードを山札の一番下に置いてもよい$/, K('peek')], [/^自分のホロビトを1体選ぶ。手札からコスト(\d+)以下のホロビトを1体選び、そのホロビトの一番下に置いてもよい。そうしたなら、カードを1枚引く$/, N('tuck')], [/^(?:自分の)?手札からコスト(\d+)以上のホロビトを1体見せてもよい。そうしたなら、カードを1枚引く$/, N('reveal')], [/^相手は手札を1枚選んで捨てる$/, K('discopp')], [/^このホロビトのパワーが正面のホロビトの2倍以上なら、正面のホロビトを破壊する$/, K('crush')], [/^このホロビトのバリアで減らす分のダメージを相手プレイヤーに与える。ただし、この効果でトドメは刺せない$/, K('barhit')], [/^自分のエナを(\d+)枚選び、未使用にする$/, N('unuse')], [/^このバトルで使われていたコスト(\d+)のワザを1枚選ぶ。そのカードを次のラインに使ってもよい$/, N('nextline')], [/^手札からコスト(\d+)以上のワザ1枚を選び、捨ててもよい。そうしたなら、自分のエナを1枚選び、未使用にする$/, N('discw')], [/^お互いのプレイヤーは自分の墓地のワザを1枚選び、エナに使用済みで置いてもよい$/, K('graveena')], [/^各プレイヤーは山札の一番上のカードをエナゾーンに使用済みで置く$/, K('topena')], [/^自分の山札の上から(\d+)枚を見る。その中からワザを1枚見せ、手札に加えてもよい。残りを好きな順で山札の一番下に置く$/, N('searchw')], [/^このカードを手札に戻す$/, K('selfhand')], [/^墓地にあるコスト(\d+)のワザを1枚選び、それを手札に戻してもよい$/, N('gravew')], [/^自分のエナにあるコスト(\d+)以下の青のワザ1枚を選び、使用してもよい$/, N('enaw')], [/^正面のホロビトのコストが(\d+)以下なら、その一番上のカードを手札に戻す$/, N('bounce')], [/^ダウンしているハートがあるなら、回復する。そうでなければ、山札の上から1枚をダウンさせてハートに加える$/, K('heartup')], [/^各プレイヤーはハートを回復する$/, K('bothheart')], [/^自分のエナを全て未使用にする。その後、自分のエナを(\d+)枚選び、それを使用済みにする$/, N('reuse')], [/^正面のホロビトの一番上のカードは、このラウンド中効果を失う$/, K('silence')], [/^このカードを墓地に置くかわりに自分のエナに未使用で置く$/, K('TOENA')]];
  const P = '(?:この(?:ホロビト|ワザ)の)?パワー[をは]\\+(\\d+)(?:する|される)', S = [[new RegExp(`^${P}$`), N('P')], [new RegExp(`^${P.replace('(?:する|される)', 'し')}、ダブルダメージを得る$`), m => `P${m[1]};DD`], [/^(?:このホロビトは)?ダブルダメージ(?:を得る)?$/, K('DD')], [/^(?:このホロビトは)?トリプルダメージ(?:を得る)?$/, K('TD')], [/^(\d+)バリア$/, N('BAR')], [/^このホロビトは破壊されない$/, K('IND')], [/^このホロビトには、?オーバービートできない$/, K('NOV')], [/^このホロビトを手札から出すなら、オーバービートでは出せない$/, K('NHO')], [/^このホロビトがラインに出ているなら、コストは1大きくなる$/, K('COSTUP')], [/^このホロビトがラインに出ているなら、コストは1小さくなる$/, K('COSTDOWN')], [/^このホロビトはバトル中、ワザやブーストでパワーが上がらない$/, K('NOUP')], [/^このホロビトと正面のホロビトはバトル中、ワザやブーストでパワーが上がらない$/, K('NOUPB')], [/^このホロビトはワザを使えない$/, K('NOWAZA')], [/^このホロビトのバトル中、正面のホロビトはブーストを使えない$/, K('NOBOOPP')], [/^このホロビトはバトルに負けてもダメージを受けない$/, K('NODMG')], [/^このバトルに勝ったなら、このホロビトが相手プレイヤーに与えるダメージを\+(\d+)する$/, N('X')], [/^ダブルオーバービート$/, K('DBL')],
    [/^このワザは、?第(\d-\d)ラインのホロビトのみ使える$/, m => 'req:line' + m[1]], [/^このワザは、?下にカードが(\d+)枚以上あるホロビトのみ使える$/, N('req:under')], [/^このワザは、?下にあるカードが(\d+)枚以上のホロビトのみ使える$/, N('req:under')], [/^このワザは、?下にあるカードが(\d+)枚以下のホロビトのみ使える$/, N('req:undermax')], [/^このワザは、?自分のホロビトが(\d+)体以上ラインに出ているときのみ使える$/, N('req:own')], [/^このワザは、?自分がこのバトルで他のワザを使っているときのみ使える$/, K('req:skilled')], [/^このホロビトは、?隣のラインにパワー(\d+)以上のホロビトがいないなら出せない$/, N('play:adj')]];
  const hit = (tb, s, c) => { for (const [re, f] of tb) { const m = re.exec(s); if (m) return f(m, c) || null; } return null; };
  function one(s, pre, col) { // 1文 → コード（だめなら null）
    let t = ''; const cs = pre.slice();
    for (let i = 0; i < 6; i++) {
      const r = hit(t ? A : S, s, col);
      if (r) { if (/^(req|play):/.test(r)) return t || cs.length ? null : r; const h = cs.length ? cs.join('&') + '>' : ''; return r.split(';').map(x => (x === 'TOENA' ? h + x : (t ? t + ':' : '') + h + x)).join(';'); }
      const a = !t && T.find(([re]) => re.test(s)); if (a) { t = a[1]; if (a[2]) cs.push(a[2]); s = s.replace(a[0], ''); continue; }
      let ok = false; for (const [re, f] of C) { const m = re.exec(s); if (m) { const v = f(m, col); if (!v) return null; cs.push(v); s = s.slice(m[0].length); ok = true; break; } } if (!ok) return null;
    }
    return null;
  }
  return (text, col) => { // col は 赤・緑・青
    const src = String(text || '').normalize('NFC').replace(/[０-９＋]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[～〜]/g, '-').replace(/\s+/g, ''), fx = [], miss = [];
    let s = src; for (let i = 0; i < 3; i++) s = s.replace(/（[^（）]*）/g, '');
    for (const b of s.split('●').map(x => x.trim()).filter(Boolean)) {
      const k = /^エナ詠み([赤緑青])(\d+)(.*)$/.exec(b), y = !k && /^共鳴：([^・（]+)(.*)$/.exec(b); let pre = [], list = [b];
      if (k) { if (k[1] !== col) { miss.push(b); continue; } pre = ['ena' + k[2]]; list = k[3].split('・').filter(Boolean); }
      if (y) { pre = ['race=' + y[1]]; list = y[2].split('・').filter(Boolean); }
      if (!list.length) miss.push(b);
      for (const x of list) { const r = one(x.replace(/。$/, ''), pre, col); r ? fx.push(r) : miss.push(x); }
    }
    return { fx: fx.join(';'), miss };
  };
})();
const normFx = s => (s || '').split(';').map(p => { const m = /^((?:[a-z]+:)?)(.*)>(.*)$/.exec(p); return m ? m[1] + m[2].split('&').sort().join('&') + '>' + m[3] : p; }).sort().join(';');

/* ---- 取り込み ---- */
const JP = { 赤: 'R', 緑: 'G', 青: 'B' };
const str = (v, n) => String(v ?? '').normalize('NFC').replace(/[|\r\n]/g, ' ').trim().slice(0, n), arr = v => (Array.isArray(v) ? v : [v]).map(x => str(x, 80)).filter(Boolean).slice(0, 12);
function fromOfficial(o) { // ブックマークレットの1枚 → ほろるーむのカード
  const race = str(o.race, 30).split('・'), tr = str(o.trigger, 20), k = /ワザ/.test(o.type) ? 'W' : /ホロビト/.test(o.type) ? 'H' : '', col = str(o.color, 10), t = str(o.text, 1500), r = text2fx(t, col);
  const id = str(o.no, 12).toUpperCase(), num = v => (/^\+?\d+$/.test(String(v ?? '').replace(/,/g, '').trim()) ? +String(v).replace(/,/g, '') : NaN);
  const c = { id, n: str(o.name, 40), k, c: JP[col] || '', cost: num(o.cost), pow: num(o.power), b: /あり/.test(o.boost) ? 1 : 0, r: k === 'H' ? race[0] : '', tr: { エントリートリガー: 'E', オーバートリガー: 'O', ドロートリガー: 'D', ラストオーバートリガー: 'L' }[tr] || '', fx: r.fx }, miss = r.miss;
  if (tr && !c.tr) miss.push(`トリガー「${tr}」`);
  if (/ダブルダメージ|バリア|トリプルダメージ|共鳴|エナ詠み|ダブルオーバービート/.test(o.keyword) && !t) miss.push(`キーワード能力「${str(o.keyword, 40)}」`);
  return { c, miss, tx: t, rc: c.r && !RACES[c.r] ? [race[1] || '', c.r[0]] : null, meta: { kana: str(o.kana, 60), rar: arr(o.rar), set: arr(o.set), il: arr(o.illust) }, img: o.img };
}
const FIELD = { n: '名前', k: '種類', c: '色', cost: 'コスト', pow: 'パワー', b: 'ブースト', r: '種族', tr: 'トリガー' };
function planImport(text) {
  const j = JSON.parse(text); if (!j || j.app !== 'hororoom' || !Array.isArray(j.cards)) throw new Error('ほろるーむ用のブックマークレットのデータではありません');
  const P = { add: [], diff: [], same: 0, re: 0, fx: [], bad: [], all: [] }, mine = new Map();
  const same = (a, b) => ['n', 'k', 'c', 'cost', 'pow', 'r', 'b', 'tr'].every(k => a[k] === b[k]);
  for (const o of j.cards.slice(0, 5000)) {
    if (!o || typeof o !== 'object') continue; const x = fromOfficial(o), c = x.c;
    const e = [...(Number.isFinite(c.cost) && Number.isFinite(c.pow) ? [] : ['コストかパワーが数字ではありません']), ...cardErr(c).filter(t => !(x.rc && t.startsWith('種族')))];
    if (e.length) { P.bad.push(`${c.id} ${c.n}：${e[0]}`); continue; }
    let ex = DB[c.id]; x.to = c.id;
    if (!ex) { // 同じ中身の再録は、もとのカードにまとめる
      ex = LIST.find(d => same(d, c)) || [...mine.values()].find(d => same(d, c) && normFx(d.fx) === normFx(c.fx));
      if (ex) { x.to = ex.id; P.re++; } else { mine.set(c.id, c); P.add.push(x); if (x.miss.length) P.fx.push(x); }
    } else {
      x.dif = Object.keys(FIELD).filter(k => ex[k] !== c[k]);
      if (x.dif.length) P.diff.push(x); else P.same++;
      if (normFx(ex.fx) !== normFx(c.fx) && !ENT[c.id]?.ok) { x.keep = true; P.fx.push(x); }
    }
    P.all.push(x);
  }
  if (!P.all.length && !P.bad.length) throw new Error('カードが入っていません'); return P;
}
async function applyImport(P, fix) {
  let pics = 0, ng = 0;
  const put = (c, x) => putCard(c, { ok: undefined, ...(x.rc ? { rc: x.rc } : {}), ...(x.miss.length || x.keep ? { tx: x.tx, miss: x.miss.length ? x.miss : ['登録ずみの効果コードと、公式の文の読み取りがちがいます'] } : { tx: undefined, miss: undefined }) });
  for (const x of P.add) put(x.c, x);
  for (const x of P.diff) if (fix) put({ ...x.c, fx: DB[x.c.id].fx }, x);
  for (const x of P.fx) if (x.keep && !(fix && x.dif.length)) put(DB[x.c.id], x);
  for (const x of P.all) {
    const m = ENT[x.to], u = (a = [], b) => [...new Set([...a, ...b])];
    setEnt(x.to, { ...m, kana: x.meta.kana || m.kana, rar: u(m.rar, x.meta.rar), set: u(m.set, x.meta.set), il: u(m.il, x.meta.il) });
    const g = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof x.img === 'string' ? x.img : '');
    if (g && (x.to === x.c.id || !ENT[x.to].img)) try { if (await putImg(x.to, new Blob([Uint8Array.from(atob(g[2]), c => c.charCodeAt(0))], { type: g[1] }))) pics++; } catch { ng++; }
  }
  saveDR(); buildDB(); return { pics, ng };
}
const needCheck = () => Object.entries(ENT).filter(([, v]) => v.miss?.length);
const officialH = () => `<h3 style="margin-top:0">公式カードリストから取り込む</h3><ol style="padding-left:1.4em;margin:0 0 12px"><li>「ブックマークレットをコピー」を押し、ブラウザのブックマーク（お気に入り）のURL欄に貼り付けて保存します。名前は「ほろるーむ取り込み」など。最初の1回だけです。</li><li>公式カードリストを開いて、そのブックマークを押します。</li><li>出てきた画面でカードを集め、コピーかファイル保存をして、下の欄に入れます。</li></ol>
<div class="row"><button class="hot" data-a="bmcopy">ブックマークレットをコピー</button><a href="https://www.takaratomy.co.jp/products/horobeat-cardgame/cardlist/" target="_blank" rel="noopener" style="color:var(--hot)">公式カードリストを開く</a></div>
<label class="f" style="margin-top:14px">コピーした内容を貼り付け<textarea id="o-t" rows="3" spellcheck="false"></textarea></label><label class="f" style="margin-top:8px">または、保存したファイル<input type="file" id="o-f" accept=".json,application/json"></label><div class="row" style="margin-top:10px"><button class="hot" data-a="oread">中身を確認する</button></div>
${needCheck().length ? `<h3>効果の確認が必要なカード（${needCheck().length}）</h3><p class="mute">自動で読み取れなかった効果があります。公式の文を見て効果コードを直し、保存すると一覧から消えます。</p><div class="lst">${needCheck().map(([id, v]) => `<div><div class="g"><b>${esc(id)} ${esc(DB[id].n)}</b><div class="mute">${v.miss.map(esc).join('<br>')}</div></div><button data-ec="${esc(id)}">効果を直す</button></div>`).join('')}</div>` : ''}`;
Object.assign(ACT, {
  bmcopy: () => copy(bmURL()),
  async oread(b) {
    const f = $('#o-f').files[0]; let P; b.disabled = true;
    try { const t = f ? await f.text() : $('#o-t').value.trim(); if (!t) throw new Error('貼り付けるか、ファイルを選んでください'); P = planImport(t); } catch (e) { return toast(e instanceof SyntaxError ? 'データが途中で切れているか、形がちがいます' : e.message); } finally { b.disabled = false; }
    const li = (h, L) => (L.length ? `<h3>${h}（${L.length}）</h3><div class="mute">${L.slice(0, 40).join('<br>')}${L.length > 40 ? '<br>ほか' : ''}</div>` : ''), nm = x => esc(`${x.c.id} ${x.c.n}`), val = (k, c) => (k === 'b' ? (c.b ? 'あり' : 'なし') : k === 'k' ? KIND[c.k] : k === 'c' ? COLN[c.c] : k === 'tr' ? TRN[c.tr] || 'なし' : c[k]), ims = P.all.filter(x => x.img).length;
    const d = dlg(`<h3 style="margin-top:0">取り込む内容</h3><p>新しいカード<b>${P.add.length}</b>・登録ずみと同じ<b>${P.same}</b>・再録<b>${P.re}</b>・ちがいあり<b>${P.diff.length}</b>${ims ? `・画像<b>${ims}</b>枚` : ''}</p>${li('新しいカード', P.add.map(nm))}${li('登録ずみとちがうところ', P.diff.map(x => `${nm(x)}：${x.dif.map(k => esc(`${FIELD[k]} ${val(k, DB[x.c.id])}→${val(k, x.c)}`)).join('、')}`))}${P.diff.length ? '<label class="row" style="margin-top:8px"><input type="checkbox" id="o-x" checked>公式の内容に合わせる</label>' : ''}${li('効果の確認が必要', P.fx.map(nm))}${li('取り込めないカード', P.bad.map(esc))}<div class="row" style="margin-top:16px"><button class="hot" id="o-ok">取り込む</button><button data-x>やめる</button></div>`);
    d.querySelector('#o-ok').onclick = async e => {
      e.target.disabled = true; e.target.textContent = '取り込んでいます…'; const r = await applyImport(P, d.querySelector('#o-x')?.checked); d.close(); show();
      dlg(`<p>この端末の下書きに取り込みました。新しいカードは${P.add.length}種類${r.pics ? `、新しい画像は${r.pics}枚` : ''}です。</p>${drN() ? '<p>公開すると、スマホやほかの人のアプリにも届きます。</p><button class="hot" data-a="publish">マスタに公開</button>' : '<p>公開中の内容と同じなので、公開しなくて大丈夫です。</p>'}${r.ng ? `<p>画像${r.ng}枚は、この端末の空きが足りないなどで保存できませんでした。</p>` : ''}${needCheck().length ? `<p>効果の確認が必要なカードが${needCheck().length}種類あります。この画面の一覧から直せます。</p>` : ''}`);
    };
  },
});
document.addEventListener('click', e => { const b = e.target.closest('[data-ec]'); if (b) editCard(b.dataset.ec); });

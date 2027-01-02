/* ナルトカード — admin.js（管理者用だけ）：カードの編集の項目と点検（画面の本体は card/d-admin.js） */
const FXHELP = [['タイミング（前につけて「:」。ターン1回は「!:」）', TIMING, k => k + ':'], ['条件（後ろに「>」、「&」でつなぐ。「!」をつけると逆）', CONDN, k => k], ['いつも働く動き', STATN, k => k], ['タイミングつきの動き（「,」その後、「/」前ができた時だけ、末尾「?」してもよい）', ACTN, k => k]];
const helpH = () => `<details class="fxh"><summary>効果コードの書き方</summary><p>「タイミング:条件&gt;動き」を「;」でつないで書きます。たとえば <code>a:selfsum,stop</code> は「サポート・相手のアタック中：このカードを登場させる。その後、そのアタックを中止させる」です。</p><p>対象は動きの後ろに <code>[ ]</code> で、「.」でつなぎます：c キャラ／l リーダーも／o 相手／m 自分／r レスト／e EX以外／x このカード以外／a すべて／n2 2枚まで／q10 パワー10以上／p5 パワー5以下／#特徴／=名前（| で「か」）／me このカード／it 選んだカード</p>${FXHELP.map(([h, o, f]) => `<b>${h}</b><table class="ltab">${Object.entries(o).map(([k, v]) => `<tr><td><code>${esc(f(k))}</code></td><td class="tl">${esc(typeof v === 'string' ? v : v(3, 'c'))}</td></tr>`).join('')}</table>`).join('')}</details>`;
function cardErr(c) {
  const e = fxErrors(c.fx).slice(); if (!idOk(c.id)) e.push('番号は N-001 や ST01-001 のように書いてください'); if (!c.n || c.n.length > 40) e.push('名前を40文字以内で入れてください'); if (!KINDN[c.k]) e.push('種類が L・C・X ではありません'); if (!COLN[c.c]) e.push('色がありません');
  if (!NUMK.every(k => Number.isInteger(c[k]) && c[k] >= 0 && c[k] <= 99)) e.push('数字は0〜99で入れてください'); if (c.tg.length > 120 || c.sn.length > 40) e.push('特徴かサポート名が長すぎます'); if (supOf(c) && !c.sn) e.push('サポート名がありません'); return e;
}
const AD = {
  no: '番号', noLen: 12, txLen: 1500, fxLen: 400, blank: { n: '', k: 'C', c: 'R', cost: 0, dmg: 1, pow: 5, hp: 5, tg: '', sn: '', fx: '' },
  form: (i, s) => { const n = 'type="number" min="0" max="99"'; return `${i('n', '名前', 'maxlength="40"')}${s('k', '種類', Object.entries(KINDN))}${s('c', '色', Object.entries(COLN))}${i('cost', 'チャクラ', n)}${i('dmg', 'DMG', n)}${i('pow', 'パワー', n)}${i('hp', 'HP（リーダーは LIFE）', n)}${i('tg', '特徴（空白区切り）', 'maxlength="120"')}${i('sn', 'サポート名', 'maxlength="40"')}`; },
  eg: 'N-001', list: '公式カードリスト', first: '先攻', line: '番号|名前|種類 L C X|色 R B G Y P K|チャクラ|DMG|パワー|HP|特徴（空白区切り）|サポート名|効果コード',
  idOf: s => { const m = /([a-z]{1,3}(?:\d{2})?)[-_](\d{3})/i.exec(s); return m && `${m[1]}-${m[2]}`.toUpperCase(); },
};

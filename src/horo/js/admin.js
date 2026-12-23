/* ほろるーむ — admin.js（管理者用だけ）：カード一覧・編集・画像・取り込み/書き出し・点検・自己テスト・プレイ学習
 * デッキ配布・更新履歴・ログは、ばぼるーむの管理者用と同じファイルを使う */

/* ========== 編集 ========== */
const FXHELP = [['タイミング（前につけて「:」）', TIMING, k => k + ':'], ['条件（後ろに「>」、「&」でつなぐ）', { ...CONDN, req: 1 }, k => k], ['いつも働く動き', STATN, k => k], ['タイミングつきの動き', ACTN, k => k]];
const say1 = (k, v) => { try { return typeof v === 'string' ? v : v({ line: '2-5', race: '=スザク' }[k] || (k === 'cost' ? 2 : 3), 'R'); } catch { return ''; } };
const needN = v => typeof v === 'function' && v.length > 0;
const helpH = () => `<details class="fxh"><summary>効果コードの書き方</summary><p>効果は「タイミング:条件&amp;条件&gt;動き」を「;」でつないで書きます。たとえば <code>DD;enter:ena3&gt;draw1</code> は「ダブルダメージ。出たとき、同じ色のエナが3枚以上なら1枚引く」です。ワザを使える条件は <code>req:line1-2</code>、出せる条件は <code>play:adj4000</code> のように書きます。</p>${FXHELP.map(([h, o, f]) => `<b>${h}</b><table class="ltab">${Object.entries(o).filter(([k]) => k !== 'req').map(([k, v]) => `<tr><td><code>${esc(f(k))}${needN(v) ? { line: '2-5', race: '=スザク', P: '3000', adj: '4000' }[k] || '3' : ''}</code></td><td class="tl">${esc(k === 'P' ? 'パワー+3000' : k === 'adj' ? CONDN.adj(4000) : say1(k, v))}</td></tr>`).join('')}</table>`).join('')}</details>`;
function cardErr(c) {
  const e = fxErrors(c.fx).slice();
  if (!idOk(c.id)) e.push('番号は HB02-001 のように書いてください'); if (!c.n || c.n.length > 40) e.push('名前を40文字以内で入れてください');
  if (!KIND[c.k]) e.push('種類が H か W ではありません'); if (!COLN[c.c]) e.push('色が R・G・B ではありません'); if (!(c.cost >= 0 && c.cost <= 20)) e.push('コストが0〜20ではありません'); if (!(c.pow >= 0 && c.pow <= 50000)) e.push('パワーが0〜50000ではありません');
  if (c.tr && !TRN[c.tr]) e.push('トリガーが正しくありません'); if (c.r && !RACES[c.r]) e.push(`種族「${c.r}」がありません`); return e;
}

/* 共通の管理画面（card/d-admin.js）に渡す、このゲームだけの値 */
const AD = {
  /* カードを編集（画面は card/d-admin.js の editCard） */
  no: '番号', noLen: 12, txLen: 1500, fxLen: 300, blank: { n: '', k: 'H', c: 'B', cost: 2, pow: 3000, b: 0, r: 'ジャスティス', tr: 'E', fx: '' },
  form: (i, s) => `${i('n', '名前', 'maxlength="40"')}${s('k', '種類', Object.entries(KIND))}${s('c', '色', Object.entries(COLN))}${i('cost', 'コスト', 'type="number" min="0" max="20"')}${i('pow', 'パワー', 'type="number" min="0" max="50000" step="500"')}${s('b', 'ブースト', [['0', 'なし'], ['1', 'あり（+2000）']])}${s('r', '種族', [['', 'なし'], ...Object.keys(RACES).map(r => [r, raceN(r)])])}${s('tr', 'トリガー', [['', 'なし'], ...Object.entries(TRN)])}`,
  eg: 'HB01-001', list: '公式カードリスト', first: '先手',
  line: '番号|名前|H か W|色 R G B|コスト|パワー|ブースト 1か0|種族|トリガー E O D L|効果コード',
  idOf: s => { const m = /([a-z]+\d*)[-_](\d{3})/i.exec(s); return m && `${m[1]}-${m[2]}`.toUpperCase(); }, // ファイル名 → 番号
};

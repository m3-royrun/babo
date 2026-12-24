/* まべるーむ — admin.js（管理者用だけ）：カードの編集・点検の追加分
 * デッキ配布・更新履歴・ログは、ばぼるーむの管理者用と同じファイルを使う */
const FXHELP = [['いつ（trig の時だけ。場所の後ろに「.」）', TIMING, k => '.' + k], ['X の決め方（{ } で囲む）', XDEF, k => `{${k}}`], ['条件（後ろに「>」、「&」でつなぐ。「!」をつけると逆）', CONDN, k => k], ['対象（動きの後ろに [ ] で。「.」でつなぐ）', FILT, k => k], ['常時の動き', STATN, k => k], ['誘発・起動の動き（「,」その後、「/」そうした場合、末尾「?」してもよい）', ACTN, k => k], ['能力（これだけで1つの効果）', KWN, k => k]];
const say1 = v => { try { return typeof v === 'string' ? v : v(3, ''); } catch { return ''; } };
const needN = v => typeof v === 'function' && /n/.test((/^\(?(\w+)/.exec(v.toString()) || [])[1] || '') && /\bn\b.*\bn\b/.test(v.toString());
const helpH = () => `<details class="fxh"><summary>効果コードの書き方</summary><p>効果は「種類@場所.いつ:条件&gt;動き」を「;」でつないで書きます。種類は trig（誘発）・auto（常時）・acti（起動）・cacti（対抗起動）、場所は field・battle・base・hand・retreat・void です。場所の後ろに「!」でターン1回。たとえば <code>trig@field.call:prune[o.p4000.b]?</code> は「コールされて場に出た時、相手のバトルのパワー4000以下のキャラをヴォイドへ送ってもよい」です。</p>${FXHELP.map(([h, o, f]) => `<b>${h}</b><table class="ltab">${Object.entries(o).map(([k, v]) => `<tr><td><code>${esc(f(k))}${o !== FILT && needN(v) ? '3' : ''}</code></td><td class="tl">${esc(say1(v))}</td></tr>`).join('')}</table>`).join('')}</details>`;
function cardErr(c) {
  const e = fxErrors(c.fx).slice();
  if (!idOk(c.id)) e.push('番号は BP01-001 のように書いてください'); if (!c.n || c.n.length > 80) e.push('名前を80文字以内で入れてください'); if (!colOk(c.c)) e.push('色は R Y B G P O（2色なら RY のように、この順）で書いてください');
  if (!(c.cost >= 0 && c.cost <= 12)) e.push('レベルが0〜12ではありません'); if (!(c.pow >= 0 && c.pow <= 50000)) e.push('パワーが0〜50000ではありません'); if (!(c.rg >= 0 && c.rg <= 9)) e.push('レンジが0〜9ではありません'); if (c.tg.length > 160) e.push('特徴が長すぎます'); return e;
}
/* 訳の確認が必要なカード：Claude に渡して訳してもらうための文 */
const jaTodo = () => oneNo(Object.entries(ENT).filter(([, v]) => v.jm?.length));
document.addEventListener('click', e => { if (e.target.id === 'jtodo') copyText(jaTodo().map(([id, v]) => `${id}\n${v.tx}\n→ 訳せなかった所：${v.jm.join(' / ')}`).join('\n\n'), 'コピーしました。Claude に貼り付けてください'); });

/* 共通の管理画面（card/d-admin.js）に渡す、このゲームだけの値 */
const AD = {
  /* カードを編集（画面は card/d-admin.js の editCard） */
  no: '番号', noLen: 24, txLen: 2000, fxLen: 500, blank: { n: '', c: 'R', cost: 1, pow: 1000, rg: 1, tg: '', fx: '' },
  form: (i, s) => `${i('n', '名前', 'maxlength="80"')}${i('c', '色（R Y B G P O）', 'maxlength="2" autocapitalize="characters"')}${i('cost', 'レベル', 'type="number" min="0" max="12"')}${i('pow', 'パワー', 'type="number" min="0" max="50000" step="500"')}${i('rg', 'レンジ', 'type="number" min="0" max="9"')}${i('tg', '特徴（/ 区切り）', 'maxlength="160"')}`,
  tx: '公式の文（英語）', noFx: '自動で処理する効果はありません',
  more: E => `<label>日本語のカード名<input id="e-jn" maxlength="80" value="${esc(E.jn || '')}"></label><label>日本語訳<textarea id="e-ja" rows="5" maxlength="2000">${esc(E.ja || '')}</textarea></label><button type="button" id="e-tr">英語の文から訳と効果コードを作り直す</button><div id="e-tm"></div>`,
  bind(tidy, pv) { $('#e-tr').onclick = () => { const r = readText(tidy('#e-tx')); $('#e-ja').value = r.ja; $('#e-fx').value = r.fx; $('#e-tm').innerHTML = [...r.miss.map(x => '訳せなかった文：' + x), ...r.fxmiss.map(x => '自動で処理できない効果：' + x)].map(x => `<div class="bad fs13">${esc(x)}</div>`).join(''); pv(); }; },
  save: tidy => ({ jm: undefined, ja: tidy('#e-ja'), jn: tidy('#e-jn') || undefined }),
  eg: 'BP01-001', list: '公式のカードリスト', first: '先攻', line: '番号|名前|色 RYBGPO|レベル|パワー|レンジ|特徴（/ 区切り）|効果コード',
  idOf: s => { const m = /([a-z]{1,6}\d{1,4}(?:[-_][a-z])?)[-_](\d{2,3})/i.exec(s); return m && `${m[1].replace('_', '-')}-${m[2]}`.toUpperCase(); }, // ファイル名 → 番号
  check(it, ed) { const L = jaTodo(), no = oneNo(DB.filter(c => !c.sum && c.text && !ENT[c.id].ja), c => c.id); return it(!L.length, L.length ? `日本語訳の確認が必要なカード ${L.length}種類` : `日本語訳はすべてそろっています（${kindN()}種類）`, L.length ? '<p class="mute fs13 m0">自動で訳せなかった文が、英語のまま残っています。番号を押して「日本語訳」を直して保存すると、一覧から消えます。</p><button type="button" id="jtodo">まとめてコピー（Claude に訳してもらう用）</button>' + ed(L.map(([id, v]) => [id, `${id} ${BY[id].n}`])) : '') + (no.length ? it(false, `訳がマスタに入っていないカード ${no.length}種類`, ed(no.map(c => [c.id, c.id + ' ' + c.n]))) : ''); },
};

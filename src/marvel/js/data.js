/* まべるーむ — data.js：色・場所の表と、カード1行の読み書き。
 * カードそのもの（名前・数値・効果）はここに書かない。Supabase の marvel_master から読む（base.js）
 * 1行 = 番号|名前|色 RYBGPO（2色なら並べる）|レベル|パワー|レンジ|特徴（/ 区切り）|効果コード */
const COLN = { R: '赤', Y: '黄', B: '青', G: '緑', P: '紫', O: '橙' };
const COLH = { R: '#d8232a', Y: '#d99a00', B: '#1d6fd1', G: '#1f8a4c', P: '#7b3fc4', O: '#e06a10' };
const COLS = 'RYBGPO', colOk = v => /^(?=.{1,2}$)R?Y?B?G?P?O?$/.test(v), colN = v => [...v].map(x => COLN[x]).join('・');
/* 場の場所：0 フロント・1 左ウィング・2 右ウィング・3 バック（ここまでがバトル）・4〜9 ベース */
const LOCN = ['フロント', 'ウィング（左）', 'ウィング（右）', 'バック'], isB = l => l < 4, locN = l => (isB(l) ? LOCN[l] : 'ベース');
const CARD_KEYS = ['id', 'n', 'c', 'cost', 'pow', 'rg', 'tg', 'fx'];
function parseCardLine(line) {
  const a = line.split('|'), o = {};
  CARD_KEYS.forEach((k, i) => (o[k] = (a[i] || '').trim()));
  for (const k of ['cost', 'pow', 'rg']) o[k] = +o[k] || 0;
  o.k = 'L'; return o;
}
const cardLine = c => CARD_KEYS.map(k => c[k] ?? '').join('|');
const tagsOf = d => (d.tg ? d.tg.split('/').map(t => t.trim()).filter(Boolean) : []);
/* 名前・特徴をくらべる形（効果コードで使う記号と空白を取りのぞき、大文字・小文字をそろえる） */
const nkm = new Map(), nk = s => { let v = nkm.get(s); if (v === undefined) { v = nk0(s); if (nkm.size < 9000) nkm.set(s, v); } return v; };
const nk0 = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s.,\/|&>;:!\[\]{}?^#=~@「」'’-]/g, '');
/* 「二つ名」キャラ名 → キャラ名 */
const charName = n => String(n).replace(/^\s*[「『].*?[」』]\s*/, '') || String(n);

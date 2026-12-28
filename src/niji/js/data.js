/* にじるーむ — data.js：クラス・色の表と、カード1行の読み書き。
 * カードそのもの（名前・数値・効果）はここに書かない。Supabase の niji_master から読む（base.js）
 * 1行 = 番号|名前|L ライバー/E イベント/S ステージ/C チャンネル|クラス S L C T（2つ持つものは ST のように並べる）|レベル|パワー|色 ROYGBIV|タグ（空白区切り・#なし）|限定|IRIS ONE 1/0|効果コード */
const KINDN = { L: 'ライバー', E: 'イベント', S: 'ステージ', C: 'チャンネル' };
const CLSN = { S: '太陽', L: '月', C: '彗星', T: '星' };
/* クラスは1つか2つ（SLCT の順）。clsN … 「太陽・星」のような名前／clsHit … 2枚に同じクラスがあるか */
const clsOk = v => /^(?=.{1,2}$)S?L?C?T?$/.test(v), clsN = v => [...v].map(x => CLSN[x]).join('・'), clsHit = (a, b) => [...a.c].some(x => b.c.includes(x));
const CLS_ALL = [...'SLCT'].flatMap((a, i, L) => [a, ...L.slice(i + 1).map(b => a + b)]).sort((a, b) => a.length - b.length);
const COLS7 = 'ROYGBIV';
const COLN = { R: 'R', O: 'O', Y: 'Y', G: 'G', B: 'B', I: 'I', V: 'V' }; // 画面に出す色の記号（漢字ではなく英字で出す）
const COLJ = { R: '赤', O: '橙', Y: '黄', G: '緑', B: '青', I: '藍', V: '紫' }; // 色の名前（読み上げと、カードの取り込みに使う）
const COLH = { R: '#e5383b', O: '#f77f00', Y: '#f2c200', G: '#2b9f4b', B: '#1e88e5', I: '#3b46b5', V: '#8e3fc2' };
const CARD_KEYS = ['id', 'n', 'k', 'c', 'cost', 'pow', 'cl', 'tg', 'lim', 'io', 'fx'];
function parseCardLine(line) {
  const a = line.split('|'), o = {};
  CARD_KEYS.forEach((k, i) => (o[k] = (k === 'fx' ? a.slice(i).join('|') : a[i] || '').trim())); // 効果コードの中の「|」（#A|B）は区切りではない
  o.cost = +o.cost || 0; o.pow = +o.pow || 0; o.io = +o.io ? 1 : 0;
  return o;
}
const cardLine = c => CARD_KEYS.map(k => c[k] ?? '').join('|');
const tagsOf = d => (d.tg ? d.tg.split(/\s+/).filter(Boolean) : []);
/* 名前・タグをくらべる形（効果コードで使う記号と空白を取りのぞく） */
const nk = s => String(s ?? '').normalize('NFKC').replace(/[\s.,\/|&>;:!\[\]?^#=~]/g, '');
/* 限定：チャンネルカードが条件に合うか（同じ# ／「名前」／ #タグ） */
function limOk(c, ch) {
  if (!c.lim) return true; if (!ch) return false;
  const T = tagsOf(ch).map(nk), names = [...c.lim.matchAll(/「(.+?)」/g)].map(m => nk(m[1])), tags = [...c.lim.matchAll(/#([^#、・「」\s]+)/g)].map(m => nk(m[1]));
  if (/同じ\s*[#＃]/.test(c.lim)) return tagsOf(c).some(t => T.includes(nk(t)));
  if (names.length || tags.length) return names.includes(nk(ch.n)) || tags.some(t => T.includes(t));
  return true;
}

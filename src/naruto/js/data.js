/* ナルトカード — data.js：種類・色の表と、カード1行の読み書き。
 * カードそのもの（名前・数値・効果）はここに書かない。Supabase の naruto_master から読む（base.js）
 * 1行 = 番号|名前|L リーダー/C キャラ/X EXキャラ|色 R B G …|チャクラ（サポートのコスト。なければ 0）|DMG|パワー|HP（リーダーは LIFE）|特徴（空白区切り・#なし）|サポート名|効果コード
 * ルールは、公式の総合ルールがまだ出ていないので、体験会（ジャンプフェスタ2027）の説明をもとにした「仮ルール」。数は下の RULE にまとめてある */
const RULE = { deck: 30, hand: 5, sup: 5, chakra: 5, second: 2, draw: 2 }; // deck … デッキの枚数（体験会は30枚。製品版は50枚の予定なので、発売されたら 50 にする）／second … 後攻がはじめに足すライフ
const KINDN = { L: 'リーダー', C: 'キャラ', X: 'EXキャラ' };
const COLN = { R: '赤', B: '青', G: '緑', Y: '黄', P: '紫', K: '黒' };
const COLH = { R: '#d62f5f', B: '#3f9cc4', G: '#1f9a80', Y: '#d9a514', P: '#8a4cc4', K: '#55596a' };
const CARD_KEYS = ['id', 'n', 'k', 'c', 'cost', 'dmg', 'pow', 'hp', 'tg', 'sn', 'fx'], NUMK = ['cost', 'dmg', 'pow', 'hp'];
function parseCardLine(line) {
  const a = line.split('|'), o = {};
  CARD_KEYS.forEach((k, i) => (o[k] = (k === 'fx' ? a.slice(i).join('|') : a[i] || '').trim())); // 効果コードの中の「|」（=A|B）は区切りではない
  for (const k of NUMK) o[k] = +o[k] || 0;
  return o;
}
const cardLine = c => CARD_KEYS.map(k => c[k] ?? '').join('|');
const tagsOf = d => (d.tg ? d.tg.split(/\s+/).filter(Boolean) : []);
/* 名前・特徴をくらべる形（効果コードで使う記号と空白を取りのぞく） */
const nk = s => String(s ?? '').normalize('NFKC').replace(/[\s.,\/|&>;:!\[\]?^#=~]/g, '');

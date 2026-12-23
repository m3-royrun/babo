/* ほろるーむ — base.js：カード・デッキ・画像・マスタと、アカウントへの自動保存（ばぼるーむの 02-data.js にあたる）
 * ばぼるーむの共用ファイル（対戦記録・配布・更新履歴など）が使う名前（DB・DECKS・card・saveDecks・imgCss・rerender など）をここで用意する
 *   ID … 番号（いちばんふつうのレアリティ）か「番号_レアリティ」。ばぼるーむと同じく、1枚ずつ分けて管理する（しくみは card/d-base.js）
 *   MA  … 公開中のマスタ { version, cards: { ID: 情報 }, decks: はじめのデッキ }（horo_master から読み、端末に控える）
 *   DR  … 管理者用だけ。まだ公開していない変更 { cards: { ID: 情報 または null（削除） } }
 *   ENT … 2つを重ねた一覧。情報 = { l: カード1行, img: 画像の名前, kana, rar, set, il, rc: 新しい種族, tx: 公式の効果の文, miss: 効果コードの確認が必要な所, ok }
 *   DB  … 画面で使うカードの配列。エンジン用の項目（n k c cost pow b r tr fx）と、共用ファイル用の項目（no name type rar text aff）を両方持つ */
/* カードの並べ方：ホロビト → ワザ、コストの小さい順、名前順（よみがながあればそれで） */
const cardOrd = (a, b) => (a.k === 'W') - (b.k === 'W') || a.cost - b.cost || (BY[a.id]?.pos || a.n).localeCompare(BY[b.id]?.pos || b.n, 'ja') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const NO_RE = /^[A-Z]+\d*-\d{3}$/; // カード番号の形
/* マスタも外から来たデータ。形と長さを確かめたものだけ使う */
function okEnt(id, e) {
  if (!e || typeof e !== 'object' || typeof e.l !== 'string' || e.l.length > 600) return false;
  const c = parseCardLine(e.l);
  return c.id === id && idOk(id) && !!c.n && c.n.length <= 40 && ['H', 'W'].includes(c.k) && ['R', 'G', 'B'].includes(c.c) && c.cost >= 0 && c.cost <= 20 && c.pow >= 0 && c.pow <= 50000 && (!e.img || okImgName(e.img));
}
/* 一覧の1枚に、画面と共用ファイルで使う項目を足す（番号・名前・レアリティなどは buildDB で入れてある） */
function fillCard(c, e) {
  if (c.r && !RACES[c.r]) RACES[c.r] = Array.isArray(e.rc) ? [String(e.rc[0] || '').slice(0, 20), String(e.rc[1] || c.r[0]).slice(0, 1)] : ['', c.r[0]];
  c.type = c.k === 'W' ? 'event' : 'char'; c.aff = raceN(c.r);
  c.pos = String(e.kana || '').slice(0, 60); c.grade = strs(e.il).join(' '); /* 検索用：読みがな・イラスト */
  jaText(c, e);
}

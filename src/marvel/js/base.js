/* まべるーむ — base.js：カード・デッキ・画像・マスタと、アカウントへの自動保存（ばぼるーむの 02-data.js にあたる）
 * ばぼるーむの共用ファイル（対戦記録・配布・更新履歴など）が使う名前（DB・DECKS・card・saveDecks・imgCss・rerender など）をここで用意する
 *   MA  … 公開中のマスタ { version, cards: { 番号: 情報 }, decks: はじめのデッキ }（marvel_master から読み、端末に控える）
 *   DR  … 管理者用だけ。まだ公開していない変更 { cards: { 番号: 情報 または null（削除） } }
 *   ENT … 2つを重ねた一覧。情報 = { l: カード1行, img: 画像の名前, rar, set, tx: 公式の英語の文, ja: 日本語訳, jm: 訳の確認が必要な所, miss: 効果コードの確認が必要な所, ok }
 *   DB  … 画面で使うカードの配列。エンジン用の項目（data.js の CARD_KEYS）と、共用ファイル用の項目（no name type rar text aff）を両方持つ */
/* カードの並べ方：レベルの小さい順、色、名前順 */
const cardOrd = (a, b) => a.cost - b.cost || COLS.indexOf(a.c[0]) - COLS.indexOf(b.c[0]) || charName(a.n).localeCompare(charName(b.n)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const idOk = id => typeof id === 'string' && id.length <= 24 && /^[A-Z]{1,6}\d{0,4}(?:-[A-Z0-9]{1,8}){1,3}$/.test(id);
/* カードの文を日本語訳で出すか（この端末の設定。対戦のメニューとカードの詳細で切りかえる） */
let JP = !!store.get('jp', false);
/* マスタも外から来たデータ。形と長さを確かめたものだけ使う */
function okEnt(id, e) {
  if (!e || typeof e !== 'object' || typeof e.l !== 'string' || e.l.length > 900) return false;
  const c = parseCardLine(e.l);
  return c.id === id && idOk(id) && !!c.n && c.n.length <= 80 && colOk(c.c) && c.cost >= 0 && c.cost <= 12 && c.pow >= 0 && c.pow <= 50000 && c.rg >= 0 && c.rg <= 9 && (!e.img || okImgName(e.img));
}
function buildDB() {
  ENT = {};
  for (const [id, e] of Object.entries(MA.cards || {})) if (okEnt(id, e)) ENT[id] = e;
  for (const [id, e] of Object.entries(DR.cards)) if (e) ENT[id] = e; else delete ENT[id];
  BY = {};
  for (const [id, e] of Object.entries(ENT)) {
    const c = parseCardLine(e.l), s = (v, n) => (typeof v === 'string' ? v.slice(0, n).trim() : '');
    c.edited = id in DR.cards; c.rars = strs(e.rar); c.set = strs(e.set);
    c.no = id; c.name = c.n; c.type = 'char'; c.rar = c.rars.join('/'); c.tags = tagsOf(c); c.aff = c.tags.join('/');
    c.text = s(e.tx, 2000); c.ja = s(e.ja, 2000) || (c.text ? readText(c.text).ja : descFx(c).join('\n')); c.sum = !c.text && !!c.fx; if (c.sum) c.text = c.ja; c.hasfx = !!c.text;
    c.pos = charName(c.n); c.grade = c.ja; /* 検索用：キャラの名前・日本語訳 */
    BY[id] = c;
  }
  DB = Object.values(BY).sort(byNo);
  PRESETS = (Array.isArray(DR.decks) ? DR.decks : Array.isArray(MA.decks) ? MA.decks : []).filter(okPreset);
}

/* ほろるーむ — base.js：カード・デッキ・画像・マスタと、アカウントへの自動保存（ばぼるーむの 02-data.js にあたる）
 * ばぼるーむの共用ファイル（対戦記録・配布・更新履歴など）が使う名前（DB・DECKS・card・saveDecks・imgCss・rerender など）をここで用意する
 *   MA  … 公開中のマスタ { version, cards: { 番号: 情報 }, decks: はじめのデッキ }（horo_master から読み、端末に控える）
 *   DR  … 管理者用だけ。まだ公開していない変更 { cards: { 番号: 情報 または null（削除） } }
 *   ENT … 2つを重ねた一覧。情報 = { l: カード1行, img: 画像の名前, kana, rar, set, il, rc: 新しい種族, tx: 公式の効果の文, miss: 効果コードの確認が必要な所, ok }
 *   DB  … 画面で使うカードの配列。エンジン用の項目（n k c cost pow b r tr fx）と、共用ファイル用の項目（no name type rar text aff）を両方持つ */
/* カードの並べ方：ホロビト → ワザ、コストの小さい順、名前順（よみがながあればそれで） */
const cardOrd = (a, b) => (a.k === 'W') - (b.k === 'W') || a.cost - b.cost || (BY[a.id]?.pos || a.n).localeCompare(BY[b.id]?.pos || b.n, 'ja') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const idOk = id => /^[A-Z]+\d*-\d{3}$/.test(id);
/* マスタも外から来たデータ。形と長さを確かめたものだけ使う */
function okEnt(id, e) {
  if (!e || typeof e !== 'object' || typeof e.l !== 'string' || e.l.length > 600) return false;
  const c = parseCardLine(e.l);
  return c.id === id && idOk(id) && !!c.n && c.n.length <= 40 && ['H', 'W'].includes(c.k) && ['R', 'G', 'B'].includes(c.c) && c.cost >= 0 && c.cost <= 20 && c.pow >= 0 && c.pow <= 50000 && (!e.img || okImgName(e.img));
}
function buildDB() {
  ENT = {};
  for (const [id, e] of Object.entries(MA.cards || {})) if (okEnt(id, e)) ENT[id] = e;
  for (const [id, e] of Object.entries(DR.cards)) if (e) ENT[id] = e; else delete ENT[id];
  BY = {};
  for (const [id, e] of Object.entries(ENT)) {
    const c = parseCardLine(e.l);
    if (c.r && !RACES[c.r]) RACES[c.r] = Array.isArray(e.rc) ? [String(e.rc[0] || '').slice(0, 20), String(e.rc[1] || c.r[0]).slice(0, 1)] : ['', c.r[0]];
    c.edited = id in DR.cards;
    c.rars = strs(e.rar); c.set = strs(e.set);
    c.no = id; c.name = c.n; c.type = c.k === 'W' ? 'event' : 'char'; c.rar = c.rars.join('/'); c.aff = raceN(c.r);
    c.pos = String(e.kana || '').slice(0, 60); c.grade = strs(e.il).join(' '); /* 検索用：読みがな・イラスト */
    /* 効果の文：公式の文（取り込んだもの）をそのまま。まだ無いカードだけ、効果コードから作った要約を出す */
    const tx = typeof e.tx === 'string' ? e.tx.slice(0, 1500).trim() : '';
    c.sum = !tx && !!c.fx; c.text = tx ? tx.replace(/\s*●/g, '\n●').trim() : descFx(c).map(x => '・' + x).join('\n');
    BY[id] = c;
  }
  DB = Object.values(BY).sort(byNo);
  PRESETS = (Array.isArray(DR.decks) ? DR.decks : Array.isArray(MA.decks) ? MA.decks : []).filter(okPreset);
}

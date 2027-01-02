/* ナルトカード — base.js：カードの並べ方と、マスタの形の確かめ（一覧・デッキ・保存の本体は card/d-base.js） */
/* 並べ方：リーダー → EXキャラ → キャラ、チャクラの少ない順、名前順 */
const cardOrd = (a, b) => 'LXC'.indexOf(a.k) - 'LXC'.indexOf(b.k) || a.cost - b.cost || (BY[a.id]?.pos || a.n).localeCompare(BY[b.id]?.pos || b.n, 'ja') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const NO_RE = /^[A-Z]{1,3}(\d{2})?-\d{3}$/; // カード番号の形（N-001・ST01-001・NT01-001）
/* マスタも外から来たデータ。形と長さを確かめたものだけ使う */
function okEnt(id, e) {
  if (!e || typeof e !== 'object' || typeof e.l !== 'string' || e.l.length > 700) return false; const c = parseCardLine(e.l);
  return c.id === id && idOk(id) && !!c.n && c.n.length <= 40 && !!KINDN[c.k] && !!COLN[c.c] && NUMK.every(k => Number.isInteger(c[k]) && c[k] >= 0 && c[k] <= 99) && c.sn.length <= 40 && (!e.img || okImgName(e.img));
}
/* 一覧の1枚に、画面と共用ファイルで使う項目を足す */
function fillCard(c, e) {
  c.type = 'char'; c.tags = tagsOf(c); c.aff = c.tags.map(t => '#' + t).join(' '); c.pos = String(e.kana || '').slice(0, 60); c.grade = strs(e.il).join(' ');
  jaText(c, e);
}

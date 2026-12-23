/* おとるーむ — data.js：カード1枚の形・効果コードの読み書き（ユーザー用・管理者用の両方）
 * カード（マスタの1件） = {
 *   t: 種類 A=オートリカ / X=創生 / G=原初 / M=機士,  n: 名前,  at: 属性 K=煌 / C=狂,  no: 数字1〜6,  q: 山札に入る枚数,
 *   c1,f1,x1: 通常効果の必要エネルギー・効果コード・公式の文（機士は覚醒前）   c2,f2,x2: 強化効果（機士は覚醒後）
 *   sp: 速度, lv: 難易度, aw: 覚醒条件のコード, ax: 覚醒条件の公式の文, p1,p2: 永続効果（覚醒前・後）, n2: 覚醒後の名前（機士だけ）
 *   img, img2: 画像の名前（img2 は機士の覚醒後）,  ok: 1 = 実物のカードと見くらべて確認ずみ }
 * 効果コードは「条件>動き;動き」。前の動きから順に処理する。カードの中身はリポジトリに入れない（autorica_master 表） */
const ATN = { K: '煌', C: '狂' }, TYN = { A: 'オートリカ', X: '創生', G: '原初', M: '機士' };
const LIFE_MAX = 20, STAGE_MAX = 6, TRACK_MAX = 4;
const CONDS = {
  hand: n => `自分の手札が${n}枚以下のとき使える`,
  tdmg: n => `このターンに合計${n}ダメージ以上与えていたら使える`,
  only: () => '自分の舞台がこのカードだけのとき使える',
};
const ACTS = {
  dmg: n => `相手に${n}ダメージ`,
  self: n => `自分に${n}ダメージ`,
  heal: n => `自分のライフを${n}回復`,
  draw: n => `山札から${n}枚引く`,
  dis: n => `自分の手札を${n}枚選んで捨てる`,
  odis: n => `相手の手札をランダムに${n}枚捨てさせる`,
  osteal: n => `相手の手札をランダムに${n}枚、自分の手札に加える`,
  oene: n => `相手のエネルギーを${n}枚選んで捨てる`,
  enetop: n => `山札の上から${n}枚を自分のエネルギーに置く`,
  enehand: n => `自分の手札を${n}枚選んでエネルギーに置く`,
  enetrash: n => `捨て札から${n}枚選んで自分のエネルギーに置く`,
  untap: n => `自分のレストのオートリカを${n}体アクティブにする`,
  attr: () => '自分の手札1枚の属性を、このターンだけ変える（変えたカードは共鳴召喚で舞台に置けない）',
  num: () => '自分の手札1枚の数字を、このターンだけ1増やすか減らす（変えたカードは共鳴召喚で舞台に置けない）',
  take: () => '相手の舞台のオートリカを1体選び、自分の舞台にアクティブで共鳴召喚する（原初は選べない）',
  summon: () => '手札を1枚選び、自分の舞台にアクティブで共鳴召喚する',
  tstage: n => `自分の舞台のオートリカを${n}体捨て札にする`,
  disdmg: n => `手札を${n}枚まで捨て札にして、相手に捨て札にした枚数×1ダメージ`,
  exile: () => 'このカードをゲームから除外する',
  mk: n => `ゆらぎを煌へ${n}動かす`,
  mc: n => `ゆらぎを狂へ${n}動かす`,
};
const AWAKE = {
  life: n => `自分のライフが${n}以下になったとき`,
  stage: n => `自分の舞台のオートリカが${n}体以上のとき`,
  used: () => 'このカードの起動効果を1回使ったとき',
  tdmg: n => `1ターンに相手へ合計${n}ダメージ以上与えたとき`,
};
const PASS = { noheal: '自分のライフは回復しない' };
const NONUM = ['only', 'attr', 'num', 'take', 'summon', 'exile', 'used']; // 数を書かないもの
const op1 = s => { const m = /^([a-z]+)(\d{0,2})$/.exec(String(s || '').trim()); return m ? { a: m[1], n: m[2] === '' ? 1 : +m[2], raw: m[2] } : null; };
const FXC = new Map();
function parseFx(s) {
  s = String(s || '').trim(); if (FXC.has(s)) return FXC.get(s);
  const i = s.indexOf('>'), cut = (t, d) => t.split(d).map(x => x.trim()).filter(Boolean), r = { conds: cut(i < 0 ? '' : s.slice(0, i), '&').map(op1), acts: cut(i < 0 ? s : s.slice(i + 1), ';').map(op1) };
  FXC.set(s, r); return r;
}
function fxErrors(s) {
  const { conds, acts } = parseFx(s), e = [], ck = (L, T, w) => { for (const o of L) if (!o || !Object.hasOwn(T, o.a)) e.push(`${w}に読めないものがあります`); else if (!NONUM.includes(o.a) && (!o.raw || o.n < 1)) e.push(`「${o.a}」の後ろに数を書いてください`); };
  ck(conds, CONDS, '効果コードの条件'); ck(acts, ACTS, '効果コードの動き'); if (conds.length && !acts.length) e.push('条件だけで動きがありません'); return e;
}
const awErr = s => { if (!s) return []; const o = op1(s); return !o || !Object.hasOwn(AWAKE, o.a) || (!NONUM.includes(o.a) && !o.raw) ? ['覚醒条件が読めません'] : []; };
/* 効果コードから作る短い説明（公式の文が入っていない時に出す） */
const descFx = s => { const { conds, acts } = parseFx(s), f = (o, T) => (o && T[o.a] ? T[o.a](o.n) : ''); return [...conds.map(o => f(o, CONDS)), ...acts.map(o => f(o, ACTS))].filter(Boolean).map(x => x + '。').join(''); };
const descAw = s => { const o = op1(s); return o && AWAKE[o.a] ? AWAKE[o.a](o.n) : ''; };
/* 短く（舞台のボタン・カードの上に出す） */
const SHORT = { dmg: n => `${n}ダメージ`, self: n => `自分に${n}`, heal: n => `${n}回復`, draw: n => `${n}枚引く`, dis: n => `${n}枚捨てる`, odis: n => `手札破壊${n}`, osteal: n => `手札を奪う${n}`, oene: n => `エネ破壊${n}`, enetop: n => `エネ+${n}`, enehand: n => `エネ+${n}`, enetrash: n => `エネ+${n}`, untap: () => '再起動', attr: () => '属性変更', num: () => '数字±1', take: () => '奪う', summon: () => '召喚', tstage: n => `舞台${n}体捨てる`, disdmg: n => `${n}枚まで捨てて同じ数ダメージ`, exile: () => '', mk: n => `煌へ${n}`, mc: n => `狂へ${n}` };
const shortFx = s => parseFx(s).acts.map(o => (o && SHORT[o.a] ? SHORT[o.a](o.n) : '')).filter(Boolean).join('・');

const CARD_KEYS = ['t', 'n', 'at', 'no', 'q', 'c1', 'f1', 'x1', 'c2', 'f2', 'x2', 'sp', 'lv', 'aw', 'ax', 'p1', 'p2', 'n2', 'img', 'img2', 'ok'];
const idOk = id => /^[a-z][a-z0-9-]{0,19}$/.test(id);
/* 直したほうがよいところ（空なら問題なし） */
function cardErr(id, c) {
  const e = [], int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, str = (v, n) => v === undefined || (typeof v === 'string' && v.length <= n);
  if (!idOk(id)) e.push('IDは英小文字で始まる20文字まで（英小文字・数字・-）です');
  if (!c || typeof c !== 'object') return ['形が正しくありません'];
  if (!TYN[c.t]) e.push('種類が正しくありません'); if (!c.n || !str(c.n, 30)) e.push('名前を30文字以内で入れてください');
  if (c.t === 'A' && (!ATN[c.at] || !int(c.no, 1, 6))) e.push('属性と数字（1〜6）を入れてください');
  if ((c.t === 'A' || c.t === 'X') && !int(c.q, 0, 30)) e.push('山札の枚数は0〜30です');
  if (c.t === 'M' && !int(c.sp, 0, 999)) e.push('速度を入れてください');
  for (const k of ['c1', 'c2']) if (c[k] !== undefined && !int(c[k], 0, 9)) e.push('必要エネルギーは0〜9です');
  for (const k of ['f1', 'f2']) if (!str(c[k], 120)) e.push('効果コードが長すぎます'); else e.push(...fxErrors(c[k]));
  for (const k of ['x1', 'x2', 'ax']) if (!str(c[k], 400)) e.push('効果の文が長すぎます');
  if (!str(c.n2, 30) || !str(c.aw, 12)) e.push('覚醒後の名前か条件が長すぎます'); else e.push(...awErr(c.aw));
  for (const k of ['p1', 'p2']) if (c[k] && !Object.hasOwn(PASS, c[k])) e.push('永続効果が読めません');
  for (const k of ['img', 'img2']) if (c[k] && !okImgName(c[k])) e.push('画像の名前が正しくありません');
  return [...new Set(e)];
}
const pickKeys = c => Object.fromEntries(CARD_KEYS.filter(k => c[k] !== undefined && c[k] !== '' && c[k] !== null).map(k => [k, c[k]]));

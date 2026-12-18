/* バボカ!!BREAK 対戦シミュレーター — 01-core.js
 * 共通の小道具：$、esc（HTMLに入れる文字の無害化）、localStorage、数字の読み取り、パラメータ名の表、正規表現の部品（rx）。ほかの全ファイルがこれを使う
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== 基本 ========== */
const $ = s => document.querySelector(s);
/* 実行中に起きたエラーを記録（管理者用の点検で表示） */
const ERRLOG = [];
window.addEventListener('error', e => ERRLOG.push(`${new Date().toLocaleTimeString()} ${e.message}`));
window.addEventListener('unhandledrejection', e =>
  ERRLOG.push(`${new Date().toLocaleTimeString()} ${e.reason?.message || e.reason}`),
);
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const P = ['sv', 'bl', 'rc', 'ts', 'at'],
  PN = { sv: 'サーブ', bl: 'ブロック', rc: 'レシーブ', ts: 'トス', at: 'アタック' },
  PS = { sv: 'サ', bl: 'ブ', rc: 'レ', ts: 'ト', at: 'ア' };
/* スキル文を読む正規表現の部品：パラメータ・エリア・キャラの役割の名前／フェイズの名前 */
const RX_P = 'サーブ|ブロック|レシーブ|トス|アタック',
  RX_PH = 'サーブ|ブロック|ドロー|レシーブ|トス|アタック';
/* rx`…${RX_P}…` で正規表現を作る（\d などの \ はそのまま書ける）。rxg は g フラグ付き */
const rx = (s, ...v) => new RegExp(String.raw(s, ...v)),
  rxg = (s, ...v) => new RegExp(String.raw(s, ...v), 'g');
const PH = {
  serve: 'サーブ',
  block: 'ブロック',
  draw: 'ドロー',
  receive: 'レシーブ',
  toss: 'トス',
  attack: 'アタック',
};
/* 端末への保存。本番／開発・ユーザー／管理者のアプリが同じ場所（オリジン）に置かれるので、
   キーの頭に CFG.ns（例 babo:prod:app:）を付けて混ざらないようにする */
const skey = k => CFG.ns + String(k).replace(/^vbsim\./, '');
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(skey(k));
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      if (v === null || v === undefined) localStorage.removeItem(skey(k));
      else localStorage.setItem(skey(k), JSON.stringify(v));
    } catch (e) {}
  },
};
const toNum = v => {
  if (v == null) return null;
  const s = String(v)
    .trim()
    .replace(/[－ー−‐-]/g, '-');
  if (s === '' || s === '-') return null;
  const n = parseInt(
    s.replace(/[０-９]/g, d => '０１２３４５６７８９'.indexOf(d)),
    10,
  );
  return isNaN(n) ? null : n;
};

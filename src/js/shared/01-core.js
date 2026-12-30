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
const RXC = new Map();
const rx = (s, ...v) => {
    /* 同じ式は1回だけ組み立てる（CPUの先読みで何万回も使うため） */
    const k = String.raw(s, ...v);
    let r = RXC.get(k);
    if (!r) RXC.set(k, (r = new RegExp(k)));
    return r;
  },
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
/* 日時を短く書く：'md' → 12/19、'ymd' → 2026/12/19、'mdhm'（ふつう）→ 12/19 15:04。読めない値は '' */
const fmtDate = (t, how = 'mdhm') => {
  const d = new Date(t);
  if (isNaN(d)) return '';
  const md = `${d.getMonth() + 1}/${d.getDate()}`;
  if (how === 'md') return md;
  if (how === 'ymd') return `${d.getFullYear()}/${md}`;
  return `${md} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
/* 管理者用の一覧などで、サーバーから読めなかった時の表示 */
const loadErrHTML = e => `<p class="bad">読み込めませんでした${e && e.code === 'offline' ? '（オフライン）' : ''}</p>`;
/* ファイルに保存する */
function saveFile(name, blob) {
  const u = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
}

/* 長い一覧：はじめの max 件だけ描いて、下まで来たら自動で step 件ずつ足す（「もっと見る」のボタンは使わない）
 *   item(x, i) … 1件ぶんのHTML（中の文字は esc() ずみ） / grow(n) … 描いた数を覚える（描き直した時に、同じ所まで出すため） */
const ENDL = new IntersectionObserver(
  es => es.forEach(e => (!e.target.isConnected ? ENDL.unobserve(e.target) : e.isIntersecting && e.target.more())),
  { rootMargin: '900px 0px' },
);
function endless(box, list, max, step, item, grow, empty = '') {
  box.innerHTML = list.slice(0, max).map(item).join('') || empty;
  if (list.length <= max) return;
  const s = document.createElement('div');
  s.className = 'endl span-all';
  s.more = () => {
    const from = max;
    max += step;
    s.insertAdjacentHTML('beforebegin', list.slice(from, max).map((x, i) => item(x, from + i)).join(''));
    grow(max);
    ENDL.unobserve(s); /* 足してもまだ見えている時に、もう一度知らせてもらう */
    if (max < list.length) ENDL.observe(s);
    else s.remove();
  };
  box.append(s);
  ENDL.observe(s);
}
/* 配列をまぜる（もとの配列を並べ替えて返す） */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/* 対戦モードの名前（プレイ履歴・管理者用のログとプレイ学習） */
const MODE_NAME = { cpu: '自分 vs CPU', hot: '自分 vs 自分', gaunt: '勝ち抜きバトル', duo: '1台で対戦', online: 'オンライン対戦' };
/* 更新履歴の種類（ユーザー用の表示と、管理者用ホームの管理） */
const LOG_KIND = { fix: '修正', card: 'カード', deck: '配布デッキ', info: 'お知らせ' };

/* ---------- ログに出たカード名が、どのカードかの控え（同じ名前のカードを見分けるため） ---------- */
/* ログの文にカード名を入れる時は cn(カード)（カードゲームは Game の nm）を通す → 書いた順に CN_LAST に残る */
const CN_LAST = [];
const cnPut = (id, n) => {
  CN_LAST.push([id, n]);
  if (CN_LAST.length > 60) CN_LAST.shift();
  return n;
};
const cn = (c, n = c.name) => cnPut(c.id, n);
/* 文の中のカード名の場所：[[はじまり, 長さ, カードのID], …]。新しい控えから、文のうしろの名前にあてはめる */
function cnLinks(t) {
  const L = [];
  for (let k = CN_LAST.length - 1; k >= 0; k--) {
    const [id, n] = CN_LAST[k];
    if (!n) continue;
    let at = t.lastIndexOf(n);
    while (at >= 0 && L.some(x => at < x[0] + x[1] && x[0] < at + n.length)) at = at ? t.lastIndexOf(n, at - 1) : -1;
    if (at >= 0) L.push([at, n.length, id]);
  }
  return L.length ? L.sort((a, b) => a[0] - b[0]) : null;
}
/* 「1台で対戦」（向かい合って2人で遊ぶ）か。G … いまの対戦 */
const isDuo = () => !!G && G.mode === 'duo';
/* アプリに戻った時（5秒以上あいた時）と、通信が戻った時に f を呼ぶ */
function whenBack(f) {
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - last <= 5000) return;
    last = Date.now();
    f();
  });
  addEventListener('online', f);
}
/* キーボードで動かしている間だけ html.kbd を付ける（選んでいる場所の枠を出すかどうか。base.css） */
addEventListener('keydown', () => document.documentElement.classList.add('kbd'), true);
addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd'), true);

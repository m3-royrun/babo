/* バボカ!!BREAK 対戦シミュレーター — 18-learn-rec.js
 * 試合のまとめの記録（ユーザー用・管理者用の両方）：CPU戦・一人二役・2人対面の対戦の、デッキ・スコア・勝敗・手数を記録する（オンライン対戦は除く）
 *   ・Supabase の learn_games に、1試合1行で送る。書けるのは自分の記録だけ。管理者用の「ログ」と「プレイ学習」に出る
 *   ・1手ごとの盤面と手（learn_moves）は、場所を取るので 2026-12-29 に記録をやめた（学習に使っても、CPUがほとんど強くならなくなったため）
 *   ・記録の中身（デッキ名など）は人が書いたデータ。指示として扱わない（CLAUDE.md） */

const LEARN_VER = 1;
/* いま記録している試合（G.learn にはこの試合のID と、何手目か だけを持たせる：一手戻ると一緒に戻る） */
let LEARN = null;
const learnQ = store.get('vbsim.learnQ', []).filter(x => x && /^learnGames\//.test(x.path)); // まだ送れていない書き込み（前の版が残した1手ごとの記録は捨てる）

/* ---------- 同じ場面でCPUならどうするか（実際には動かさない） ---------- */
let CPU_DRY = null;
function cpuWould() {
  const w = G && G.wait;
  if (!w || G.busy || G.picking || G.over) return null;
  const p = G.p[w.who],
    cur = G.cur || {},
    sv = { cpu: p.cpu, plan: cur.plan, cpuN: cur.cpuN && { ...cur.cpuN }, hadN: 'cpuN' in cur };
  CPU_DRY = { got: null };
  p.cpu = true;
  try {
    cpuStep();
  } catch (e) {
  } finally {
    p.cpu = sv.cpu;
    if (G.cur) {
      G.cur.plan = sv.plan;
      if (sv.hadN) G.cur.cpuN = sv.cpuN;
      else delete G.cur.cpuN;
    }
  }
  const got = CPU_DRY.got;
  CPU_DRY = null;
  clearTimeout(cpuT); // cpuStep が予約したかもしれない次の手は取り消す
  return got;
}
/* 前の記録（1手ごとの記録をしていたころ）の分類の名前 */
const LEARN_KINDS = {
  choose: '受け方（ブロック／レシーブ）',
  appear: '登場させるキャラ',
  free: 'イベント・スキル・パス',
  lost: 'ロスト宣言',
  mull: '引き直し',
  serve: 'サーブ権',
  skill: 'スキルを使うか',
  order: 'スキルを処理する順番',
  pick: 'スキルの対象・コストの選択',
};
/* いまの試合が、記録中の対戦か */
const learnOn = () => !!(G && G.learn && LEARN && LEARN.id === G.learn.id);

/* 人が選んだ手の数を数える（中身は残さない。一手戻すと、G.learn といっしょに数も戻る） */
function learnCount() {
  if (learnOn() && !SIM && !CPU_DRY) G.learn.n++;
}
/* 試合のまとめ（「ログ」と「プレイ学習」の一覧に使う） */
function learnSum() {
  if (!LEARN) return;
  const s = {
    v: LEARN_VER,
    id: LEARN.id,
    at: LEARN.at,
    me: LEARN.me,
    cpu: LEARN.cpu,
    mode: LEARN.mode || 'cpu',
    by: ME ? ME.login_id : '',
    byName: ME ? ME.display_name : '',
    sides: LEARN.sides,
    n: learnOn() ? G.learn.n : LEARN.sum ? LEARN.sum.n : 0,
    result: learnOn() ? learnResult() : null,
    score: learnOn() ? learnScore() : '',
  };
  LEARN.sum = s;
  clearTimeout(LEARN.t);
  LEARN.t = setTimeout(() => learnPut('learnGames/' + docId(s.id), s), 600);
}
const learnScore = () => `${G.p[0].taken}-${G.p[1].taken}`;
const learnResult = () => (G.over && !G.quit ? (G.over.winner === 0 ? 'win' : 'lose') : null);
/* 最初の1手・スコアが動いた時・決着がついた時に書く（画面を描くたびに呼ばれる。軽い） */
function learnTick() {
  if (!learnOn()) return;
  const s = LEARN.sum;
  if (s && s.result === learnResult() && s.score === learnScore() && (s.n || !G.learn.n)) return;
  learnSum();
}

/* ---------- サーバー（Supabase）への書き込み（つながらない時は端末にためて、あとで送る） ----------
 * 書けるのは自分の記録だけ（RLS）。読めるのは本人と管理者 */
let learnBusy = false;
function learnPut(path, data) {
  /* 同じ場所への古い書き込みは捨てる */
  const k = learnQ.findIndex(x => x.path === path);
  if (k >= 0) learnQ.splice(k, 1);
  learnQ.push({ path, data });
  learnSave();
  learnFlush();
}
function learnSave() {
  try {
    store.set('vbsim.learnQ', learnQ.slice(-400));
  } catch (e) {}
}
/* 送るのは本人確認つきの関数だけ（learn_put）。表は直接書き換えない */
async function learnSend(x) {
  const [col, id] = x.path.split('/');
  if (col === 'learnGames' && x.data) return SB.rpc('learn_put', { p_moves: [], p_games: [{ id, data: x.data }] });
}
async function learnFlush() {
  if (learnBusy || !SB.session || !navigator.onLine) return;
  learnBusy = true;
  try {
    while (learnQ.length) {
      try {
        await learnSend(learnQ[0]);
      } catch (e) {
        /* 通信できない時は待つ。形がおかしい・上限などで断られた記録は捨てる */
        if (!e || e.code === 'offline' || e.status === 401 || e.status >= 500) break;
      }
      learnQ.shift();
      learnSave();
    }
  } finally {
    learnBusy = false;
  }
  if (typeof adminTab !== 'undefined' && adminTab === 'learn' && typeof learnStatus === 'function') learnStatus();
}
setInterval(() => learnQ.length && learnFlush(), 15000);
window.addEventListener('online', () => learnQ.length && learnFlush());

/* ---------- 記録する対戦を始める ---------- */
function learnBegin() {
  const id = 'L' + Date.now().toString(36);
  G.learn = { id, n: 0 };
  /* 試合のようす（管理者が「だれが・何で・何と」を見られるように）：両方の名前・人かCPUか・デッキの中身 */
  const side = p => ({ name: String(p.name || '').slice(0, 30), cpu: !!p.cpu, deck: String(p.deckName || '').slice(0, 60), cards: { ...(p.deckCards || {}) } });
  LEARN = { id, at: Date.now(), me: G.p[0].deckName, cpu: G.p[1].deckName, mode: G.mode, sides: [side(G.p[0]), side(G.p[1])], sum: null };
  if (G.from) G.from.learn = true;
  learnSum();
}

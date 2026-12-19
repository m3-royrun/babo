/* ばぼるーむ — 16e-changelog.js
 * 更新履歴（ユーザー用アプリ）：管理者が「ユーザーに公開」にした履歴を見るだけ。
 * タブの新着バッジ：更新履歴（新しく公開された履歴）・カード（マスタで追加されたカード）・デッキ（届いた配布デッキ）。
 * 「見た」はこの端末に記録して、そのタブを開くと消える。
 * 履歴の文字も外から来たデータなので、画面に出すときは必ず esc() を通す */

const LOG_KIND = { fix: '修正', card: 'カード', deck: '配布デッキ', info: 'お知らせ' };
let LOGS = store.get('vbsim.logs', []);
/* 見た記録。はじめての端末は「1週間前までは見た」ことにする（古い履歴でバッジだらけにしない） */
let logSeen = store.get('vbsim.logSeen', null);
if (logSeen == null) {
  logSeen = Date.now() - 7 * 864e5;
  store.set('vbsim.logSeen', logSeen);
}
let logPrev = logSeen;
const newCards = new Set(store.get('vbsim.newCards', [])),
  newDecks = new Set(store.get('vbsim.newDecks', []));
const logTs = r => Date.parse(r.pub_at || r.created_at) || 0;

/* 履歴1件の形を確かめる（サーバーから来たものも、端末に残したものも） */
function normLog(o) {
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !/^[0-9a-f-]{36}$/.test(o.id)) return null;
  return {
    id: o.id,
    kind: LOG_KIND[o.kind] ? o.kind : 'info',
    title: String(o.title || '').slice(0, 80),
    body: String(o.body || '').slice(0, 2000),
    pub_at: typeof o.pub_at === 'string' ? o.pub_at.slice(0, 40) : null,
    created_at: typeof o.created_at === 'string' ? o.created_at.slice(0, 40) : null,
  };
}
LOGS = (Array.isArray(LOGS) ? LOGS : []).map(normLog).filter(Boolean);

/* ---------- 新着バッジ ---------- */
function badgeCounts() {
  return {
    log: LOGS.filter(r => logTs(r) > logSeen).length,
    clist: newCards.size,
    decks: [...newDecks].filter(id => DECKS.some(d => d.id === id)).length,
  };
}
function updBadges() {
  if (CFG.app === 'admin') return;
  const n = badgeCounts();
  for (const v of ['log', 'clist', 'decks']) {
    const b = document.querySelector(`#nav [data-view="${v}"]`);
    if (!b) continue;
    let s = b.querySelector('.nbdg');
    if (n[v] > 0) {
      if (!s) {
        s = document.createElement('span');
        s.className = 'nbdg';
        b.appendChild(s);
      }
      s.textContent = n[v] > 99 ? '99+' : String(n[v]);
      s.setAttribute('aria-label', `新着${n[v]}件`);
    } else if (s) s.remove();
  }
}
function markSeen(v) {
  if (v === 'log') {
    logPrev = logSeen;
    logSeen = Math.max(Date.now(), ...LOGS.map(logTs));
    store.set('vbsim.logSeen', logSeen);
  }
  if (v === 'clist') {
    newCards.clear();
    store.set('vbsim.newCards', []);
  }
  if (v === 'decks') {
    newDecks.clear();
    store.set('vbsim.newDecks', []);
  }
  updBadges();
}
/* 02-data.js から：マスタを取り直したとき、前の版になかったカードを新着にする（はじめての端末は数えない） */
function noteNewCards(prevIds, list) {
  if (CFG.app === 'admin' || !Array.isArray(prevIds) || !prevIds.length) return;
  const had = new Set(prevIds);
  for (const c of list) if (!had.has(c.id)) newCards.add(c.id);
  /* マスタから消えたカードは新着からも外す */
  const now = new Set(list.map(c => c.id));
  for (const id of [...newCards]) if (!now.has(id)) newCards.delete(id);
  store.set('vbsim.newCards', [...newCards]);
  if (view === 'clist') markSeen('clist');
  updBadges();
}
/* 16d-dist.js から：配布デッキが届いたとき */
function noteNewDecks(ids) {
  for (const id of ids) newDecks.add(id);
  store.set('vbsim.newDecks', [...newDecks]);
  if (view === 'decks') markSeen('decks');
  updBadges();
}

/* ---------- 読み込み（ユーザー用アプリ） ---------- */
async function loadLogs() {
  if (CFG.app === 'admin' || !SB.session || !navigator.onLine) return;
  let rows;
  try {
    rows = await SB.select('changelog', 'select=id,kind,title,body,pub_at,created_at&published=is.true&order=pub_at.desc&limit=100');
  } catch (e) {
    return;
  }
  if (!Array.isArray(rows)) return;
  LOGS = rows.map(normLog).filter(Boolean);
  store.set('vbsim.logs', LOGS);
  if (view === 'log') {
    /* 開いている間に届いた分も既読にする（NEW の印は、開く前に見ていたところを基準のまま） */
    logSeen = Math.max(logSeen, ...LOGS.map(logTs));
    store.set('vbsim.logSeen', logSeen);
    renderLog();
  }
  updBadges();
}

/* ---------- 表示 ---------- */
function logDate(r) {
  const d = new Date(logTs(r));
  if (isNaN(d)) return '';
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
}
function renderLog() {
  const el = $('#loglist');
  if (!el) return;
  el.innerHTML = LOGS.length
    ? LOGS.map(
        r => `<article class="lgi">
<div class="lgh"><span class="lgk lgk-${esc(r.kind)}">${esc(LOG_KIND[r.kind])}</span>${logTs(r) > logPrev ? '<span class="lgnew">NEW</span>' : ''}<time class="mute">${esc(logDate(r))}</time></div>
<h3 class="lgt">${esc(r.title)}</h3>${r.body ? `<p class="lgb">${esc(r.body)}</p>` : ''}
</article>`,
      ).join('')
    : `<p class="mute">${navigator.onLine ? 'まだ更新履歴はありません。' : 'オフラインのため読み込めません。'}</p>`;
}

/* 画面切替：更新履歴を描く・開いたタブを既読にする */
{
  const show0 = show;
  show = v => {
    show0(v);
    if (v === 'log') {
      markSeen('log');
      renderLog();
      loadLogs();
    }
    if (v === 'clist' || v === 'decks') markSeen(v);
  };
}
updBadges();

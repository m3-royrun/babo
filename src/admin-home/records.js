/* 管理者用ホーム — records.js：六刻の魔宴の「成績」（ゲームのタイルを押した画面から開く）
 * プレイのログの集計（rokkoku_play_stats）
 * 読めるのは管理者だけ。中身はユーザーの端末から届いたデータなので、数は recN、文字は esc() を通す */
const REC_GAMES = { rokkoku: recRokkoku };
const recN = v => Math.max(0, Math.min(1e7, Math.floor(+v) || 0)),
  recT = v => recN(v).toLocaleString(),
  recA = v => (Array.isArray(v) ? v : []);
async function recDlg(a) {
  openDlg(`<h3>${esc(a.name)}の成績</h3><div id="recb"><p class="mute">読み込み中…</p></div><div class="row"><button value="x">閉じる</button></div>`);
  const el = $('#recb');
  try {
    el.innerHTML = (await REC_GAMES[a.id]()) || '<p class="mute">まだ記録がありません。</p>';
  } catch (e) {
    el.innerHTML = loadErrHTML(e);
  }
}
const recRow = (n, v) => `<li><span>${n}</span><b>${v}</b></li>`;
const recBox = (r, sub, body) => `<details class="recp"><summary><b>${plogWho(r)}</b><span class="fs13">${sub}</span></summary>${body}</details>`;
async function recRokkoku() {
  const L = await SB.rpc('rokkoku_play_stats', { p_days: 0 }),
    M = new Map();
  for (const r of recA(L)) {
    const k = plogId(r),
      u = M.get(k) || { r, all: 0, last: '', m: {} };
    u.all += recN(r.games);
    u.m[r.mode] = r;
    if (String(r.last_at) > u.last) u.last = String(r.last_at);
    M.set(k, u);
  }
  return [...M.values()]
    .sort((a, b) => b.all - a.all)
    .map(u => {
      const c = u.m.cpu || {},
        fin = recN(c.finished),
        win = recN(c.wins);
      return recBox(
        u.r,
        `対戦 ${recT(u.all)}回${fin ? `・CPU戦 ${recT(win)}勝（${Math.round((win / fin) * 100)}%）` : ''}`,
        `<ul class="recl">${recRow('CPU戦の勝ち', fin ? `${recT(win)} / ${recT(fin)}戦（最後まで遊んだ分）` : 'まだありません')}${['cpu', 'hot', 'duo'].map(m => recRow(esc(PLAY_MODES[m]), `${recT(u.m[m]?.games)}回`)).join('')}${recRow('最後に遊んだ日', esc(fmtDate(u.last)))}</ul>`,
      );
    })
    .join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rec]'),
    a = b && CFG.apps.find(x => x.id === b.dataset.rec);
  if (a && REC_GAMES[a.id]) recDlg(a);
});

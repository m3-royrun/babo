/* 管理者用ホーム — records.js：氷点と六刻の魔宴の「成績」（ゲームのタイルを押した画面から開く）
 * 氷点 … みんなの記録（hyoten_records。山・カード・実績の名前と数は氷点の data.js の HD から）／ 六刻の魔宴 … プレイのログの集計（rokkoku_play_stats）
 * 読めるのは管理者だけ。中身はユーザーの端末から届いたデータなので、数は recN、文字は esc() を通す */
const REC_GAMES = { hyoten: recHyoten, rokkoku: recRokkoku };
const recN = v => Math.max(0, Math.min(1e7, Math.floor(+v) || 0)),
  recT = v => recN(v).toLocaleString(),
  recA = v => (Array.isArray(v) ? v : []),
  recLv = v => (v === undefined || v === null ? -1 : Math.max(-1, Math.min(99, Math.floor(+v) || 0)));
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
async function recHyoten() {
  const L = await SB.rpc('hyoten_records', {});
  return recA(L)
    .map(r => {
      const m = r.data && typeof r.data === 'object' ? r.data : {},
        got = v => (recLv(v) >= 0 ? `きびしさ${recLv(v)}まで登頂` : '未登頂'),
        hist = recA(m.hist).slice(0, 20).filter(x => x && typeof x === 'object');
      return recBox(
        r,
        `挑戦 ${recT(m.run)}回・登頂 ${recT(m.win)}回`,
        `<ul class="recl">${HD.M.map((x, i) => recRow(esc(x.n), `${got(recA(m.top)[i])}・最高 ${recT(recA(m.bs)[i])}点`)).join('')}${recRow('縦走', `${got(m.trek)}・最高 ${recT(recA(m.bs)[3])}点`)}${recRow('今日の山', `${recT(m.days)}日`)}${recRow('たおした敵', recT(m.kill))}${recRow('見つけたカード', `${recA(m.cs).length}枚`)}${recRow('実績', `${recA(m.ac).length} / ${HD.AC.length}`)}${recRow('最後の保存', esc(fmtDate(r.updated_at)))}</ul>${
          hist.length ? `<p class="fs13 mute m0">最近の冒険（20回まで）</p><ul class="recl">${hist.map(x => recRow(`${esc(fmtDate(+x.at))} ${esc(x.t ? '縦走' : HD.M[x.m]?.n || '')}<small class="mute"> ${esc(HD.H[x.h]?.n || '')}・きびしさ${recN(x.l)}</small>`, `${x.w ? '登頂' : recT(x.a) + 'm'}・${recT(x.s)}点`)).join('')}</ul>` : ''
        }`,
      );
    })
    .join('');
}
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

/* ほろるーむ・にじるーむ・おとるーむの共通部分 — c-play.js：対戦モード・一手戻す・ログ */
const MODES = {
  cpu: { label: ['あなた', 'CPU'], names: ['あなた', 'CPU'] },
  hot: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  duo: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  online: { label: ['あなた', '相手'], names: ['あなた', '相手'] },
};
const RANDOM = '__random', modeNow = () => document.querySelector('[name=mode]:checked')?.value || 'cpu';
const myName0 = () => ((ME && (ME.display_name || ME.login_id)) || 'あなた').slice(0, 12);
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', () => renderSetup()));
$('#resume').addEventListener('click', e => { if (e.target.id !== 'regame') return; const s = store.get('game', null); if (s) { startGame(s.cfg, s.log); show('game'); } });

/* ========== 試合を動かす ========== */
const M = { id: 0, G: null };
const keepGame = () => { if (!G?.online) store.set('game', M.G.winner === null ? { cfg: M.cfg, log: M.log } : null); };
const canUndo = () => !!M.G && !G.online && M.log.some(x => x[1]);
function undo() {
  let i = M.log.length - 1; while (i >= 0 && !M.log[i][1]) i--; if (i < 0) return toast('これより前には戻れません');
  const { peek, hide } = M; startGame(M.cfg, M.log.slice(0, i)); Object.assign(M, { peek, hide });
}
/* 下側に見せるプレイヤー。1台で2人分を動かす時は、いま操作する人の盤面が下に来る */
const viewer = () => (G.online ? G.online.me : G.mode === 'cpu' ? 0 : M.curtain || !M.req ? M.holder : M.req.r.p);
const logH = n => M.G.log.slice(-n).map(x => `<div class="p${x.p}${/^― /.test(x.t) ? ' rd' : ''}">${esc(x.t)}</div>`).join('');
addEventListener('resize', () => view === 'game' && fitHand());
const recentH = () => { const L = M.G.log.slice(-2); return L.length ? `<button type="button" class="recent" data-g="log" aria-label="直近のできごと（タップでログを開く）">${L.map(x => `<div>${esc(x.t)}</div>`).join('')}</button>` : ''; };
/* 対戦中のログ（右上の「ログ」）。開いたまま試合が進んだら、中身も新しくする */
function logFill(end) {
  const l = $('#hlogv'); if (!l || !M.G) return;
  const low = end || l.scrollHeight - l.scrollTop - l.clientHeight < 40;
  l.innerHTML = logH(400) || '<div>まだありません</div>'; if (low) l.scrollTop = l.scrollHeight;
}
$('#dlg').addEventListener('click', e => { const g = e.target.closest('[data-gi]'); if (g) { e.preventDefault(); infoDlg(g.dataset.gi); } });

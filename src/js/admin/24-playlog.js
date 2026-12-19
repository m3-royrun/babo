/* ばぼるーむ — 24-playlog.js（管理者用アプリだけ）
 * 「ログ」タブ：だれが・どのモードで・何回対戦したか（16f-playlog.js が送った記録）。
 * 読めるのは管理者だけ（Supabase の関数 play_stats / play_recent で守っている）。表示名などは人が書いたデータなので esc() を通す */

const PLAY_MODES = { cpu: '自分 vs CPU', hot: '自分 vs 自分', duo: '2人で対戦', online: 'オンライン' };
const PLAY_RES = { win: '勝ち', lose: '負け', draw: '引き分け', p1: 'P1の勝ち', p2: 'P2の勝ち' };
let plogDays = 7;
function renderPlayLog() {
  $('#aplog').innerHTML = `<div class="box">
<div class="row between mb6"><h3 class="m0">対戦のログ</h3>
<select id="plogd" class="wauto" aria-label="期間">${[
    [1, '今日から24時間'],
    [7, '7日間'],
    [30, '30日間'],
    [0, 'ぜんぶ'],
  ]
    .map(([v, t]) => `<option value="${v}"${v === plogDays ? ' selected' : ''}>${t}</option>`)
    .join('')}</select></div>
<p class="mute fs13">対戦を始めた回数です（かっこの中は最後まで終わった回数）。CPU同士・自己テストは数えません。</p>
<div id="plogs"><p class="mute">読み込み中…</p></div>
</div>
<div class="box mt10"><h3 class="mb6">最近の対戦</h3><div id="plogr"><p class="mute">読み込み中…</p></div></div>`;
  $('#plogd').onchange = e => {
    plogDays = +e.target.value || 0;
    loadPlayLog();
  };
  loadPlayLog();
}
const plogWho = r => esc(r.display_name || r.login_id || '（不明）') + (r.display_name && r.login_id ? ` <span class="mute fs13">${esc(r.login_id)}</span>` : '');
async function loadPlayLog() {
  const es = $('#plogs'),
    er = $('#plogr');
  if (!es || !er) return;
  let stats, recent;
  try {
    [stats, recent] = await Promise.all([SB.rpc('play_stats', { p_days: plogDays }), SB.rpc('play_recent', { p_limit: 50 })]);
  } catch (e) {
    const m = loadErrHTML(e);
    es.innerHTML = m;
    er.innerHTML = m;
    return;
  }
  /* 人ごとにまとめる */
  const users = new Map();
  for (const r of Array.isArray(stats) ? stats : []) {
    if (!PLAY_MODES[r.mode]) continue;
    const k = r.login_id || r.display_name;
    const u = users.get(k) || { r, m: {}, all: 0, last: '' };
    u.m[r.mode] = r;
    u.all += +r.games || 0;
    if (String(r.last_at) > u.last) u.last = String(r.last_at);
    users.set(k, u);
  }
  const list = [...users.values()].sort((a, b) => b.all - a.all);
  const cell = x => (x ? `${+x.games}<span class="mute fs13">（${+x.finished}）</span>` : '<span class="mute">－</span>');
  const sum = mode => list.reduce((s, u) => s + (u.m[mode] ? +u.m[mode].games : 0), 0);
  es.innerHTML = list.length
    ? `<div class="plscroll"><table class="ltab"><tr><th>だれ</th>${Object.values(PLAY_MODES)
        .map(t => `<th>${t}</th>`)
        .join('')}<th>合計</th><th>最後</th></tr>${list
        .map(
          u =>
            `<tr><td>${plogWho(u.r)}</td>${Object.keys(PLAY_MODES)
              .map(m => `<td>${cell(u.m[m])}</td>`)
              .join('')}<td><b>${u.all}</b></td><td class="mute fs13">${esc(fmtDate(u.last))}</td></tr>`,
        )
        .join('')}<tr><th>合計</th>${Object.keys(PLAY_MODES)
        .map(m => `<th>${sum(m)}</th>`)
        .join('')}<th>${list.reduce((s, u) => s + u.all, 0)}</th><th></th></tr></table></div>`
    : '<p class="mute">この期間の対戦はありません。</p>';
  const rows = Array.isArray(recent) ? recent : [];
  er.innerHTML = rows.length
    ? `<div class="ulist">${rows
        .map(
          r =>
            `<div class="urow"><div>${plogWho(r)}<br><span class="mute fs13">${esc(fmtDate(r.started_at))}・${esc(PLAY_MODES[r.mode] || '')}</span></div><div class="fs14">${r.ended_at ? esc(PLAY_RES[r.result] || '終了') : '<span class="mute">途中まで</span>'}</div></div>`,
        )
        .join('')}</div>`
    : '<p class="mute">まだ対戦の記録はありません。</p>';
}

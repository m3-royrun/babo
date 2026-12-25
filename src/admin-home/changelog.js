/* ちゃむげーむ 管理者用ホーム — changelog.js：「更新履歴」のタブ（全部のゲームの更新履歴を、ここ1か所で管理する）
 * 履歴はゲームごとの表に入っている（changelog・horo_changelog など。ユーザー用アプリは自分のゲームの分だけを読む）。
 * ここでは、種類・題名・内容が同じものを1件にまとめて「どのアプリに出すか」を見せ、保存・公開・削除は選んだアプリ全部にする。
 * 自動の下書き（マスタの公開・デッキの配布）は、各ゲームの管理から入る（js/admin/23-changelog.js）
 * 書き込めるのは管理者だけ（Supabase の関数 ○○log_add / log_all / log_set / log_del で守っている）。アプリの一覧は 24-playlog.js の PLOG_SRC */
const LOG_STEP = 30;
let LOGG = [], // [{ kind, title, body, rows: Map(アプリのid → 履歴), at }]
  logOk = [], // 読み込めたアプリの id
  logApp = '',
  logMax = LOG_STEP,
  logBusy = false;
const logRpc = (app, fn, arg) => SB.rpc(`${app.pre}log_${fn}`, arg);
const logPub = g => [...g.rows.values()].filter(r => r.published).length;

/* 同じ中身の履歴を1件にまとめる。同じアプリに同じ中身が2つある時は、別の1件にする */
function groupLogs(all) {
  const m = new Map();
  for (const { app, rows } of all) {
    const n = {};
    for (const r of rows) {
      const c = JSON.stringify([r.kind, r.title, r.body]),
        k = c + (n[c] = (n[c] || 0) + 1);
      if (!m.has(k)) m.set(k, { kind: r.kind, title: r.title, body: r.body, rows: new Map(), at: 0 });
      const g = m.get(k);
      g.rows.set(app.id, r);
      g.at = Math.max(g.at, Date.parse(r.pub_at || r.created_at) || 0);
    }
  }
  return [...m.values()].sort((a, b) => b.at - a.at);
}
async function renderLogs() {
  const el = $('#ahist');
  if (!$('#lglist'))
    el.innerHTML = `<div class="box">
<div class="row between mb6"><h3 class="m0">更新履歴</h3><button type="button" class="pri" id="lgadd">＋ 履歴を追加</button></div>
<p class="mute fs14">「公開」にした履歴だけが、選んだアプリの「更新履歴」に出ます。マスタの公開・デッキの配布をすると、自動で下書きが入ります。</p>
<label class="lgf">アプリ<select id="lgapp"><option value="">全部のアプリ</option>${PLOG_SRC.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label>
<p id="lgbad" class="bad m0"></p>
<p id="lgcnt" class="mute fs13"></p>
<div id="lglist"><p class="mute">読み込み中…</p></div>
</div>`;
  const all = await Promise.all(
    PLOG_SRC.map(async app => {
      try {
        const rows = await logRpc(app, 'all', {});
        return { app, rows: (Array.isArray(rows) ? rows : []).filter(r => r && /^[0-9a-f-]{36}$/.test(String(r.id))).map(r => ({ ...r, kind: LOG_KIND[r.kind] ? r.kind : 'info', title: String(r.title || ''), body: String(r.body || '') })) };
      } catch (e) {
        return { app, e };
      }
    }),
  );
  const bad = all.filter(x => x.e),
    ok = all.filter(x => !x.e);
  $('#lgbad').textContent = bad.length ? `${bad.map(x => x.app.name).join('・')}は読み込めませんでした` : '';
  if (!ok.length) return ($('#lglist').innerHTML = loadErrHTML(bad[0].e));
  logOk = ok.map(x => x.app.id);
  LOGG = groupLogs(ok);
  drawLogs();
}
function drawLogs() {
  const L = LOGG.map((g, i) => [g, i]).filter(([g]) => !logApp || g.rows.has(logApp));
  $('#lgcnt').textContent = `全${L.length}件`; // 絞り込んでいる時は、そのアプリの件数
  endless($('#lglist'), L, logMax, LOG_STEP, logRow, n => (logMax = n), '<p class="mute">まだ更新履歴はありません。</p>');
}
function logRow([g, i]) {
  const n = logPub(g),
    on = n === g.rows.size,
    st = on ? '<span class="ok">公開中</span>' : n ? `<span class="bad">一部のアプリだけ公開中（${PLOG_SRC.filter(a => g.rows.get(a.id)?.published).map(a => esc(a.name)).join('・')}）</span>` : '下書き（ユーザーには出ていません）';
  return `<div class="urow lgrow">
<div><span class="lgk lgk-${esc(g.kind)}">${esc(LOG_KIND[g.kind])}</span> <b>${esc(g.title)}</b>
<span class="mute fs13">${esc(fmtDate(g.at, 'ymd'))}・${st}</span>
<div class="lgapps">${PLOG_SRC.filter(a => g.rows.has(a.id)).map(a => `<span class="tag">${esc(a.name)}</span>`).join('')}</div>
${g.body ? `<p class="lgb fs13 m0">${esc(g.body)}</p>` : ''}</div>
<div class="row"><button type="button" class="${on ? '' : 'hot'}" data-lgact="${on ? 'off' : 'on'}" data-lgi="${i}">${on ? '取り下げ' : 'ユーザーに公開'}</button><button type="button" data-lgact="edit" data-lgi="${i}">編集</button><button type="button" class="ng" data-lgact="del" data-lgi="${i}">削除</button></div>
</div>`;
}
/* 保存：ids のアプリに入れる（まだなければ追加、あれば書きかえ）。はずしたアプリからは消す。ids が空なら全部のアプリから消す */
async function saveLog(g, v, ids, msg) {
  if (logBusy) return;
  logBusy = true;
  const bad = [];
  await Promise.all(
    PLOG_SRC.map(async app => {
      const r = g?.rows.get(app.id),
        on = ids.includes(app.id),
        p = { p_kind: v.kind, p_title: v.title, p_body: v.body, p_published: v.published };
      try {
        if (on) await (r ? logRpc(app, 'set', { p_id: r.id, ...p }) : logRpc(app, 'add', p));
        else if (r) await logRpc(app, 'del', { p_id: r.id });
      } catch (e) {
        bad.push(app.name);
      }
    }),
  );
  logBusy = false;
  toast(bad.length ? `${bad.join('・')}は変えられませんでした。もう一度試してください` : msg);
  renderLogs();
}
function editLogDlg(g) {
  const src = PLOG_SRC.filter(a => logOk.includes(a.id)), // 読み込めなかったアプリは、入っているかわからないので選べない
    pub = !!g && logPub(g) === g.rows.size; // 一部だけ公開中の時は、うっかり全部に公開しないよう、はずしておく
  openDlg(
    `<h3>${g ? '更新履歴を編集' : '更新履歴を追加'}</h3>
<div><div class="row between"><b>どのアプリに出すか</b><button type="button" id="lgall"></button></div><div class="lusers lgpick">${src.map(a => `<label><input type="checkbox" value="${esc(a.id)}"${!g || g.rows.has(a.id) ? ' checked' : ''}><span><b>${esc(a.name)}</b></span></label>`).join('')}</div>${g ? '<p class="mute fs13 m0">チェックをはずしたアプリからは消えます。</p>' : ''}</div>
<label>種類<select id="lgK">${Object.entries(LOG_KIND)
      .map(([k, n]) => `<option value="${k}"${(g ? g.kind : 'info') === k ? ' selected' : ''}>${esc(n)}</option>`)
      .join('')}</select></label>
<label>タイトル<input id="lgT" maxlength="80" value="${esc(g ? g.title : '')}" placeholder="例：勝ち抜きバトルを追加" required></label>
<label>内容<textarea id="lgB" maxlength="2000" rows="6" placeholder="くわしい内容（なくてもよい）">${esc(g ? g.body : '')}</textarea></label>
<label class="row"><input type="checkbox" id="lgP"${pub ? ' checked' : ''}> ユーザーに公開する</label>
<p id="lgerr" class="bad m0"></p>
<div class="row"><button value="ok" class="pri">保存</button><button value="no" formnovalidate>キャンセル</button></div>`,
    v => {
      if (v !== 'ok') return;
      const ids = picked(),
        title = $('#lgT').value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80),
        body = $('#lgB').value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').trim().slice(0, 2000),
        err = !ids.length ? 'アプリを1つ以上選んでください' : !title ? 'タイトルを入れてください' : '';
      if (err) {
        $('#lgerr').textContent = err;
        return false;
      }
      saveLog(g, { kind: LOG_KIND[$('#lgK').value] ? $('#lgK').value : 'info', title, body, published: $('#lgP').checked }, ids, '更新履歴を保存しました');
    },
  );
  const boxes = [...dlg.querySelectorAll('.lgpick input')],
    picked = () => boxes.filter(b => b.checked).map(b => b.value),
    upd = () => ($('#lgall').textContent = picked().length === boxes.length ? '全部はずす' : '全部選ぶ');
  boxes.forEach(b => (b.onchange = upd));
  $('#lgall').onclick = () => {
    const on = picked().length !== boxes.length;
    boxes.forEach(b => (b.checked = on));
    upd();
  };
  upd();
}
$('#ahist').addEventListener('change', e => {
  if (e.target.id !== 'lgapp') return;
  logApp = e.target.value;
  logMax = LOG_STEP;
  drawLogs();
});
$('#ahist').addEventListener('click', e => {
  if (logBusy) return;
  if (e.target.id === 'lgadd') return logOk.length ? editLogDlg(null) : toast('更新履歴を読み込めていません');
  const b = e.target.closest('[data-lgact]'),
    g = b && LOGG[+b.dataset.lgi];
  if (!g) return;
  const act = b.dataset.lgact,
    ids = [...g.rows.keys()],
    names = PLOG_SRC.filter(a => g.rows.has(a.id)).map(a => a.name).join('・');
  if (act === 'edit') return editLogDlg(g);
  if (act === 'del') return confirmDlg(`「${g.title}」を削除しますか？（${names}）`, () => saveLog(g, g, [], '削除しました'));
  if (act === 'on') return confirmDlg(`「${g.title}」をユーザーに公開しますか？（${names}）`, () => saveLog(g, { ...g, published: true }, ids, 'ユーザーに公開しました'));
  saveLog(g, { ...g, published: false }, ids, '取り下げました');
});

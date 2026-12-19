/* ばぼるーむ — 23-changelog.js（管理者用アプリだけ）
 * 更新履歴の管理：追加・編集・削除と、「ユーザーに公開」の切りかえ。
 * マスタを公開したとき・デッキを配布したときは、自動で「下書き」が入る（公開するかは管理者が選ぶ）。
 * 書き込めるのは管理者だけ（Supabase の関数 log_add / log_all / log_set / log_del で守っている） */

let LOGA = [];
async function renderLogAdmin() {
  const el = $('#alog');
  el.innerHTML = `<div class="box">
<div class="row between mb6"><h3 class="m0">更新履歴</h3><button type="button" class="pri" id="lgadd">＋ 履歴を追加</button></div>
<p class="mute fs14">「ユーザーに公開」にした履歴だけが、ユーザー用アプリの「更新履歴」タブに出ます（新着のバッジがつきます）。マスタの公開・デッキの配布をすると、自動で下書きが入ります。</p>
<div id="lglist"><p class="mute">読み込み中…</p></div>
</div>`;
  loadLogAdmin();
}
async function loadLogAdmin() {
  const el = $('#lglist');
  if (!el) return;
  try {
    const rows = await SB.rpc('log_all', {});
    LOGA = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r.id === 'string' && /^[0-9a-f-]{36}$/.test(r.id));
  } catch (e) {
    el.innerHTML = `<p class="bad">読み込めませんでした${e && e.code === 'offline' ? '（オフライン）' : ''}</p>`;
    return;
  }
  const ymd = t => {
    const d = new Date(t);
    return isNaN(d) ? '' : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  };
  el.innerHTML = LOGA.length
    ? `<div class="ulist">${LOGA.map(
        r => `<div class="urow lgrow${r.published ? '' : ' off'}">
<div><span class="lgk lgk-${esc(LOG_KIND[r.kind] ? r.kind : 'info')}">${esc(LOG_KIND[r.kind] || 'お知らせ')}</span> <b>${esc(r.title)}</b>
<span class="mute fs13">${esc(ymd(r.pub_at || r.created_at))}・${r.published ? '<span class="ok">公開中</span>' : '下書き（ユーザーには出ていません）'}</span>
${r.body ? `<p class="lgb fs13 m0">${esc(r.body)}</p>` : ''}</div>
<div class="row"><button type="button" class="${r.published ? '' : 'hot'}" data-lgact="${r.published ? 'off' : 'on'}" data-lgid="${esc(r.id)}">${r.published ? '取り下げ' : 'ユーザーに公開'}</button><button type="button" data-lgact="edit" data-lgid="${esc(r.id)}">編集</button><button type="button" class="ng" data-lgact="del" data-lgid="${esc(r.id)}">削除</button></div>
</div>`,
      ).join('')}</div>`
    : '<p class="mute">まだ更新履歴はありません。</p>';
}
const logSave = async (f, msg) => {
  try {
    await f();
    if (msg) toast(msg);
  } catch (e) {
    toast(e && e.status === 403 ? '更新履歴を書く権限がありません' : `できませんでした${e && e.code === 'offline' ? '（オフライン）' : ''}`);
  }
  if (adminTab === 'log') loadLogAdmin();
};
function editLogDlg(r) {
  openDlg(
    `<h3>${r ? '更新履歴を編集' : '更新履歴を追加'}</h3>
<label>種類<select id="lgK">${Object.entries(LOG_KIND)
      .map(([k, v]) => `<option value="${k}"${(r ? r.kind : 'fix') === k ? ' selected' : ''}>${esc(v)}</option>`)
      .join('')}</select></label>
<label>タイトル<input id="lgT" maxlength="80" value="${esc(r ? r.title : '')}" placeholder="例：「頂 黒尾」のガッツ回収を修正" required></label>
<label>内容<textarea id="lgB" maxlength="2000" rows="6" placeholder="くわしい内容（なくてもよい）">${esc(r ? r.body : '')}</textarea></label>
<label class="row"><input type="checkbox" id="lgP"${r && r.published ? ' checked' : ''}> ユーザーに公開する</label>
<p id="lgerr" class="bad m0"></p>
<div class="row"><button value="ok" class="pri">保存</button><button value="no" formnovalidate>キャンセル</button></div>`,
    v => {
      if (v !== 'ok') return;
      const t = $('#lgT').value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80),
        b = $('#lgB').value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').trim().slice(0, 2000),
        k = LOG_KIND[$('#lgK').value] ? $('#lgK').value : 'info',
        p = $('#lgP').checked;
      if (!t) {
        $('#lgerr').textContent = 'タイトルを入れてください';
        return false;
      }
      logSave(
        () =>
          r
            ? SB.rpc('log_set', { p_id: r.id, p_kind: k, p_title: t, p_body: b, p_published: p })
            : SB.rpc('log_add', { p_kind: k, p_title: t, p_body: b, p_published: p }),
        '更新履歴を保存しました',
      );
    },
  );
}
document.addEventListener('click', e => {
  if (e.target.id === 'lgadd') return editLogDlg(null);
  const b = e.target.closest('[data-lgact]');
  if (!b || !$('#alog') || !$('#alog').contains(b)) return;
  const r = LOGA.find(x => x.id === b.dataset.lgid);
  if (!r) return;
  const act = b.dataset.lgact;
  if (act === 'edit') return editLogDlg(r);
  if (act === 'del') return confirmDlg(`「${r.title}」を削除しますか？`, () => logSave(() => SB.rpc('log_del', { p_id: r.id }), '削除しました'));
  logSave(
    () => SB.rpc('log_set', { p_id: r.id, p_kind: r.kind, p_title: r.title, p_body: r.body, p_published: act === 'on' }),
    act === 'on' ? 'ユーザーに公開しました' : '取り下げました',
  );
});

/* ---------- 自動の下書き ---------- */
async function autoLogDraft(kind, title, body) {
  try {
    await SB.rpc('log_add', { p_kind: kind, p_title: String(title).slice(0, 80), p_body: String(body || '').slice(0, 2000), p_published: false });
    toast('更新履歴に下書きを入れました（「更新履歴」タブで公開できます）');
    if (adminTab === 'log') loadLogAdmin();
  } catch (e) {}
}
/* 20-publish.js から：公開する前のマスタのカードIDと、変えたカードIDから「追加」「修正」「削除」を数える */
function logMasterPublish(prevIds, changedIds) {
  const prev = new Set(prevIds || []),
    now = new Set(DB.map(c => c.id));
  const nm = id => {
    const c = card(id);
    return c ? `${c.name}${c.no ? `（${c.no}）` : ''}` : id;
  };
  const added = prevIds ? [...changedIds].filter(id => now.has(id) && !prev.has(id)) : [],
    fixed = [...changedIds].filter(id => now.has(id) && (!prevIds || prev.has(id))),
    gone = prevIds ? [...prev].filter(id => !now.has(id)) : [];
  if (!added.length && !fixed.length && !gone.length) return;
  const title = [added.length && `追加 ${added.length}枚`, fixed.length && `修正 ${fixed.length}枚`, gone.length && `削除 ${gone.length}枚`]
    .filter(Boolean)
    .join('・');
  const list = (h, ids) => (ids.length ? `${h}：${ids.slice(0, 30).map(nm).join('、')}${ids.length > 30 ? ` ほか${ids.length - 30}枚` : ''}` : '');
  autoLogDraft(
    'card',
    `カード情報を更新（${title}）`,
    [list('追加', added), list('修正', fixed), gone.length ? `削除：${gone.length}枚` : ''].filter(Boolean).join('\n'),
  );
}
/* 22-dist.js から：デッキを配布したとき */
function logDistDeck(name) {
  autoLogDraft('deck', `配布デッキ「${String(name || '無題').slice(0, 40)}」`, `デッキ一覧に「${DIST_PREFIX}${String(name || '無題').slice(0, 40)}」が追加されます。`);
}

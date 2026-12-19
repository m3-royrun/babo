/* ばぼるーむ — 22-dist.js（管理者用アプリだけ）
 * デッキの配布：この端末のデッキを選んで配布すると、全ユーザーのアプリに「（配布）デッキ名」で届く
 * （ユーザーが次にアプリを開いたとき。1つのデッキは1人1回だけ届く）
 * 書き込めるのは管理者だけ（Supabase の権限で守っている） */

async function renderDist() {
  const el = $('#adist');
  const okDeck = d => Object.keys(d.cards || {}).length > 0;
  el.innerHTML = `<div class="box">
<h3 class="mb6">デッキを配布</h3>
<p class="mute fs14">この端末のデッキを選んで「配布」を押すと、全ユーザーのアプリに「${esc(DIST_PREFIX)}デッキ名」で追加されます（次にアプリを開いたとき）。</p>
<div class="ulist">${
    DECKS.filter(okDeck)
      .map(
        d =>
          `<div class="urow"><div><b>${esc(d.name || '無題')}</b> <span class="mute">${Object.values(d.cards).reduce((a, b) => a + b, 0)}枚</span></div><div class="row"><button type="button" class="hot" data-dist="${esc(d.id)}">配布</button></div></div>`,
      )
      .join('') || '<p class="mute">デッキがありません。「デッキ」タブで作ってください。</p>'
  }</div>
</div>
<div class="box mt10"><h3 class="mb6">配布したデッキ</h3><div id="dlistd"><p class="mute">読み込み中…</p></div></div>`;
  loadDist();
}
async function loadDist() {
  const el = $('#dlistd');
  if (!el) return;
  let rows;
  try {
    rows = (await SB.rpc('dist_all', {})) || [];
  } catch (e) {
    el.innerHTML = `<p class="bad">読み込めませんでした${e && e.code === 'offline' ? '（オフライン）' : ''}</p>`;
    return;
  }
  const ymd = t => {
    const d = new Date(t);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };
  el.innerHTML = rows.length
    ? `<div class="ulist">${rows
        .map(
          r =>
            `<div class="urow${r.active ? '' : ' off'}"><div><b>${esc(DIST_PREFIX + r.name)}</b> <span class="mute">${ymd(r.created_at)}${r.active ? '' : '・取り下げ中'}</span></div><div class="row"><button type="button" data-dact="${r.active ? 'off' : 'on'}" data-did="${esc(r.id)}">${r.active ? '取り下げ' : '配布を再開'}</button><button type="button" class="ng" data-dact="del" data-did="${esc(r.id)}">削除</button></div></div>`,
        )
        .join('')}</div><p class="mute fs13">「取り下げ」にすると、まだ受け取っていない人には届かなくなります。もう届いたデッキは、それぞれの端末に残ります。</p>`
    : '<p class="mute">まだ配布していません。</p>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-dist],[data-dact]');
  if (!b || !$('#adist') || !$('#adist').contains(b)) return;
  if (b.dataset.dist) {
    const d = DECKS.find(x => x.id === b.dataset.dist);
    if (d) distDeck(d);
    return;
  }
  const id = b.dataset.did;
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const act = b.dataset.dact;
  const run = async f => {
    try {
      await f();
      loadDist();
    } catch (er) {
      toast('できませんでした');
    }
  };
  if (act === 'del')
    confirmDlg('この配布を削除しますか？（もう届いたデッキは、それぞれの端末に残ります）', () =>
      run(() => SB.rpc('dist_del', { p_id: id })),
    );
  else run(() => SB.rpc('dist_set', { p_id: id, p_active: act === 'on' }));
});

/* デッキを全ユーザーに配布する（デッキ画面の「デッキを配布」と、管理者用「デッキ配布」から） */
function distDeck(d) {
  if (!d || !Object.keys(d.cards || {}).length) return toast('カードが入っていないデッキは配布できません');
  const miss = Object.keys(d.cards).filter(id => !card(id));
  if (isDirty()) toast('未公開のカードがあります。先に「公開」タブでマスタを公開してください');
  confirmDlg(
    `「${d.name}」を全ユーザーに配布しますか？ みんなのアプリに「${DIST_PREFIX}${d.name}」で追加されます。${miss.length ? `（マスタにないカードが${miss.length}種類あります）` : ''}`,
    async () => {
      const data = { cards: d.cards };
      if (d.key) data.key = d.key;
      if (d.roles) data.roles = d.roles;
      try {
        await SB.rpc('dist_add', { p_name: String(d.name || '無題').slice(0, 40), p_data: data });
        toast(`「${d.name}」を配布しました`);
        logDistDeck(d.name);
        if (adminTab === 'dist') loadDist();
      } catch (er) {
        toast(er && er.status === 403 ? '配布する権限がありません' : `配布できませんでした（${er && er.code === 'offline' ? '通信できません' : String((er && er.message) || '').slice(0, 60)}）`);
      }
    },
  );
}
/* デッキ画面の「デッキを配布」：保存済みのデッキを配る（保存していない変更があれば先に保存してもらう） */
document.getElementById('ddist').addEventListener('click', () => {
  if (draftDirty) return toast('先に「デッキを保存」を押してください');
  distDeck(DECKS.find(x => x.id === curDeck));
});

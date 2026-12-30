/* バボカ — 23-changelog.js（管理者用アプリだけ。ほかのゲームと共用）
 * 更新履歴の自動の下書き：マスタを公開したとき・デッキを配布したときに、そのゲームの更新履歴へ下書きを入れる。
 * 見る・書く・公開するのは、管理者用ホームの「更新履歴」（src/admin-home/changelog.js） */
async function autoLogDraft(kind, title, body) {
  try {
    await SB.rpc('log_add', { p_kind: kind, p_title: String(title).slice(0, 80), p_body: String(body || '').slice(0, 2000), p_published: false });
    toast('更新履歴に下書きを入れました（管理者用ホームの「更新履歴」で公開できます）');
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
  autoLogDraft('deck', `配布デッキ「${String(name || '無題').slice(0, 40)}」`, `配布デッキ「${String(name || '無題').slice(0, 40)}」が届きます。アプリを開くと、受け取るかどうかを選べます。`);
}

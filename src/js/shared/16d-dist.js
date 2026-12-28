/* ばぼるーむ — 16d-dist.js
 * 配布デッキを受け取る（ユーザー用アプリ）：管理者が配布したデッキを、アプリを開いたときに
 * 「（配布）デッキ名」として自分のデッキに足す。1つのデッキは1回だけ受け取る（消しても戻ってこない） */

const DIST_PREFIX = '（配布）';
async function receiveDist() {
  if (CFG.app === 'admin' || !SB.session || !navigator.onLine) return;
  /* アカウントの内容と合わせる前に受け取ると、ほかの端末で直した同じデッキを上書きしてしまう */
  if (typeof sync === 'function' && !syOnce) return;
  let rows;
  try {
    rows = await SB.select('dist_decks', 'select=id,name,data,created_at&active=is.true&order=created_at');
  } catch (e) {
    return;
  }
  const got = new Set(store.get('vbsim.distGot', []));
  const added = [],
    addedIds = [];
  for (const r of rows || []) {
    if (!r || typeof r.id !== 'string' || got.has(r.id)) continue;
    got.add(r.id);
    const id = 'dist-' + r.id;
    if (DECKS.some(d => d.id === id)) continue;
    /* 配布データも人が書いたデータ：形と長さを確かめる（16a-backup.js の normDeckIn） */
    const d = normDeckIn({ ...(r.data || {}), id, name: DIST_PREFIX + String(r.name || '').slice(0, 40), updated: Date.now() });
    if (!d || !Object.keys(d.cards).length) continue;
    DECKS.push(d);
    added.push(d.name);
    addedIds.push(d.id);
  }
  store.set('vbsim.distGot', [...got]);
  if (added.length) {
    saveDecks();
    noteNewDecks(addedIds);
    rerender();
    toast(`デッキが配布されました：${added.slice(0, 3).join('、')}${added.length > 3 ? ` ほか${added.length - 3}個` : ''}`);
  }
}

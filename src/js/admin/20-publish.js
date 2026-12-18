/* ばぼるーむ — 20-publish.js（管理者用アプリだけ）
 * マスタの公開：管理者の端末で直したカードを、Supabase の master 置き場に出す
 *   1) 新しい画像をアップロード（置き場の名前は中身の sha256。同じ画像は二度送らない）
 *   2) cards.json（カードの一覧）をアップロード
 *   3) 版番号を1つ上げる（bump_master）→ ユーザーのアプリが次に開いたとき取り直す
 * 書き込めるのは管理者だけ（Supabase の権限で守っている。アプリ側の確認はおまけ） */

/* まだ公開していない変更：カードIDの集まりと、削除があったか */
const unsynced = new Set(store.get('vbsim.unsynced', []));
let pubDel = !!store.get('vbsim.pubDel', false);
const saveUnsynced = () => {
  store.set('vbsim.unsynced', [...unsynced]);
  store.set('vbsim.pubDel', pubDel);
};
const isDirty = () => unsynced.size > 0 || pubDel;
/* 04-admin.js から呼ばれる：変更を「未公開」として覚える（端末にはすぐ保存される） */
function masterPut(list) {
  for (const c of list) if (c && c.id) unsynced.add(c.id);
  saveUnsynced();
  setMS(MS);
}
function masterDel(ids) {
  for (const id of ids) unsynced.delete(id);
  pubDel = true;
  saveUnsynced();
  setMS(MS);
}
/* 02-data.js から呼ばれる：サーバーに新しい版があっても、未公開の変更があれば上書きしない */
let newerMeta = null;
function masterCanReplace(meta) {
  if (!isDirty()) return true;
  newerMeta = meta;
  return false;
}
function masterReplaced() {
  unsynced.clear();
  pubDel = false;
  newerMeta = null;
  saveUnsynced();
}
function msHTML() {
  const n = DB.length,
    v = MASTER ? `版 ${MASTER.version}` : '未公開';
  if (MS === 'busy') return `<span class="mute">● ${esc(MSG)}</span>`;
  if (MS === 'loading') return '<span class="mute">● マスタを確認中…</span>';
  if (newerMeta)
    return `<span class="bad">● ほかの端末で新しい版（${esc(newerMeta.version)}）が公開されています。</span><span class="mute">この端末の未公開の変更を公開すると上書きします</span>`;
  if (isDirty())
    return `<span class="bad">● 未公開の変更があります</span>（${unsynced.size}枚${pubDel ? '・削除あり' : ''}） <button id="mpub" class="hot">マスタに公開</button>`;
  if (MS === 'offline') return '<span class="mute">● オフライン（端末のデータで表示中）</span>';
  if (MS === 'error') return `<span class="bad">● ${esc(MSG)}</span>`;
  return `<span class="ok">● 公開済み</span>（${n}枚・${esc(v)}）`;
}
document.addEventListener('click', e => {
  if (e.target.id === 'mpub' || e.target.id === 'pubgo') publishMaster();
  if (e.target.id === 'pubreload')
    confirmDlg('この端末の未公開の変更を捨てて、公開中のマスタを読み直しますか？', () => {
      masterReplaced();
      MASTER = null;
      initMaster(true);
    });
});

const extOf = t => (t === 'image/png' ? 'png' : t === 'image/webp' ? 'webp' : 'jpg');
const pubCard = c => {
  const o = masterCard({ ...c, imgKey: c.imgKey });
  return o;
};
let pubBusy = false;
async function publishMaster() {
  if (pubBusy) return;
  if (!navigator.onLine) return toast('オフラインでは公開できません');
  pubBusy = true;
  try {
    /* 公開の前に、ほかの端末で新しい版が出ていないか確かめる */
    const meta = await fetchMeta();
    if (meta && MASTER && meta.version !== MASTER.version) {
      const ok = await new Promise(r =>
        openDlg(
          `<p>ほかの端末で新しい版（${esc(meta.version)}）が公開されています。この端末の内容で上書きしますか？</p><div class="row"><button value="ok" class="ng">上書きして公開</button><button value="no">やめる</button></div>`,
          v => r(v === 'ok'),
        ),
      );
      if (!ok) return;
    }
    const bad = [];
    /* 1) 画像 */
    const todo = DB.filter(c => isData(IMG[c.id]) && (!c.imgKey || IMGK[c.id] !== c.imgKey));
    let i = 0;
    for (const c of todo) {
      i++;
      setMS('busy', `画像をアップロード中 ${i}/${todo.length}`);
      try {
        const blob = b64Blob(IMG[c.id]);
        const key = `img/${await sha256Hex(await blob.arrayBuffer())}.${extOf(blob.type)}`;
        try {
          await SB.upload(key, blob, false);
        } catch (e) {
          /* 同じ画像がもうある（409）ならそのまま使う */
          if (!(e && (e.status === 409 || /duplicate|exists/i.test(e.message)))) throw e;
        }
        c.imgKey = key;
        setImg(c.id, IMG[c.id], key);
        /* 途中で止まっても、やり直しのときに上げ終わった画像を飛ばせるよう、ときどき保存する */
        if (i % 10 === 0) saveDB();
      } catch (e) {
        bad.push(`${c.no || c.id}（画像）`);
      }
    }
    if (bad.length) {
      saveDB();
      setMS('error', `画像をアップロードできませんでした：${bad.slice(0, 5).join('、')}${bad.length > 5 ? ` ほか${bad.length - 5}枚` : ''}`);
      toast('公開をやめました（画像のアップロードに失敗）');
      return;
    }
    /* 2) cards.json */
    setMS('busy', 'カードの一覧をアップロード中…');
    const cards = DB.map(pubCard).filter(Boolean);
    if (cards.length !== DB.length) toast(`${DB.length - cards.length}枚は形が正しくないため公開しませんでした`);
    const body = new TextEncoder().encode(JSON.stringify({ v: 1, at: new Date().toISOString(), cards }));
    const sha = await sha256Hex(body);
    const jb = new Blob([body], { type: 'application/json' });
    /* もしもの時に戻せるよう、公開した一覧を履歴にも残す */
    await SB.upload(`history/${new Date().toISOString().replace(/[:.]/g, '-')}.json`, jb, false).catch(() => {});
    await SB.upload('cards.json', jb, true);
    /* 3) 版を上げる */
    const ver = await SB.rpc('bump_master', { p_count: cards.length, p_sha: sha });
    MASTER = { version: +ver, sha256: sha, at: Date.now() };
    store.set('vbsim.masterMeta', MASTER);
    saveDB();
    unsynced.clear();
    pubDel = false;
    newerMeta = null;
    saveUnsynced();
    setMS('synced');
    toast(`マスタを公開しました（版 ${ver}・${cards.length}枚）`);
    if (adminTab === 'pub') renderPublish();
  } catch (e) {
    setMS('error', e && e.status === 403 ? '公開する権限がありません' : `公開できませんでした（${(e && e.message) || ''}）`);
  } finally {
    pubBusy = false;
  }
}

/* ---------- 管理者用「公開」タブ ---------- */
function renderPublish() {
  const el = $('#apub');
  el.innerHTML = `<div class="box">
<h3 class="mb6">マスタの公開</h3>
<p class="mute fs14">カードの追加・編集・取り込みは、まずこの端末に保存されます。「マスタに公開」を押すと、友達のアプリにも届きます（次にアプリを開いたとき自動で更新）。</p>
<p id="pubst">${msHTML()}</p>
<div class="row"><button type="button" id="pubgo" class="hot"${isDirty() || !MASTER ? '' : ''}>マスタに公開</button><button type="button" id="pubreload">公開中のマスタを読み直す</button></div>
<p class="mute fs13">いまの版：${MASTER ? esc(MASTER.version) : 'まだ公開していません'}・カード ${DB.length}枚・画像 ${DB.filter(c => IMG[c.id]).length}枚</p>
</div>
<div class="box mt10">
<h3 class="mb6">旧アプリからの引っ越し</h3>
<p class="mute fs14">旧アプリ（Claudeのアーティファクト版）の管理者用「引っ越し用に書き出し」で作ったファイルを読み込むと、カードと画像をまるごとこの端末に入れます。そのあと「マスタに公開」を押してください。</p>
<label class="mute">ファイルを選ぶ<input type="file" id="migf" accept=".json,application/json"></label>
<p id="migm" class="mute"></p>
</div>`;
  $('#migf').onchange = e => migrateFile(e.target.files[0]);
}
/* 引っ越しファイル：{ v:'babo-migrate-1', cards:[...], imgs:{ カードID: data URL } } */
async function migrateFile(f) {
  const m = $('#migm');
  if (!f) return;
  if (f.size > 200 * 1024 * 1024) return (m.textContent = 'ファイルが大きすぎます');
  try {
    const j = JSON.parse(await f.text());
    if (!j || j.v !== 'babo-migrate-1' || !Array.isArray(j.cards)) throw new Error('引っ越し用のファイルではありません');
    const list = [];
    for (const o of j.cards) {
      const c = masterCard(o);
      if (c) list.push(c);
    }
    if (!list.length) throw new Error('カードが入っていません');
    confirmDlg(`カード${list.length}枚を読み込みます。この端末のカードは置きかわります。よろしいですか？`, () => {
      store.set('vbsim.cards.backup', { at: Date.now(), cards: DB });
      let ni = 0;
      for (const c of list) {
        delete c.imgKey;
        const d = j.imgs && j.imgs[c.id];
        if (okImg(d)) {
          setImg(c.id, d);
          ni++;
        }
      }
      DB = list;
      saveDB();
      masterPut(DB);
      pubDel = true;
      saveUnsynced();
      renderPublish();
      rerender();
      $('#migm').textContent = `カード${list.length}枚・画像${ni}枚を読み込みました。「マスタに公開」を押してください。`;
    });
  } catch (e) {
    m.textContent = '読み込めませんでした：' + e.message;
  }
}

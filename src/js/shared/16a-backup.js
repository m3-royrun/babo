/* ばぼるーむ — 16a-backup.js（ユーザー用・管理者用の両方）
 * サーバーへのバックアップ：デッキと対戦記録を、1人1つだけサーバーに保存する（2回目からは上書き）。
 *   ・保存先は Supabase の backups 表。表は直接さわれず、本人確認つきの関数（save_backup / load_backup / backup_info）だけを通る
 *   ・管理者用アプリの「データ」から保存したものは、同じアカウントでユーザー用アプリを開いたときに取り込むか聞く
 *   ・表示名の変更（set_display_name）もここに置く */

const LOCAL_V = 'babo-local-1';
const MAX_BACKUP = 5 * 1024 * 1024;
/* 読み込んだデッキの形と長さを確かめる（ファイルやサーバーの中身はデータとして扱う） */
function normDeckIn(o) {
  if (!o || typeof o !== 'object') return null;
  const id = String(o.id || '').slice(0, 80);
  if (!id) return null;
  const cards = {};
  if (o.cards && typeof o.cards === 'object')
    for (const [k, v] of Object.entries(o.cards).slice(0, 200)) {
      const n = Math.trunc(+v);
      if (n > 0 && n <= 40) cards[String(k).slice(0, 80)] = n;
    }
  const d = { id, name: String(o.name || '無題').slice(0, 60), cards };
  if (o.key) d.key = String(o.key).slice(0, 80);
  if (Number.isFinite(+o.updated)) d.updated = +o.updated;
  if (Number.isFinite(+o.order)) d.order = +o.order;
  if (o.roles && typeof o.roles === 'object') {
    d.roles = {};
    for (const [k, v] of Object.entries(o.roles).slice(0, 200))
      if (Array.isArray(v)) d.roles[String(k).slice(0, 80)] = v.slice(0, 6).map(x => String(x).slice(0, 12));
  }
  return d;
}
function normRecIn(o) {
  const r = normRec(o);
  if (!r) return null;
  for (const k of ['deckName', 'opp', 'name', 'memo', 'env']) r[k] = r[k].slice(0, 200);
  r.id = r.id.slice(0, 80);
  r.date = r.date.slice(0, 10);
  r.deckId = r.deckId.slice(0, 80);
  return r;
}
/* デッキと対戦記録を足し合わせる：同じIDは入ってきた方で上書きし、ほかはそのまま残す */
function mergeLocal(j) {
  const decks = (Array.isArray(j && j.decks) ? j.decks : []).slice(0, 2000).map(normDeckIn).filter(Boolean);
  const recs = (Array.isArray(j && j.recs) ? j.recs : []).slice(0, 50000).map(normRecIn).filter(Boolean);
  const di = new Map(DECKS.map((d, i) => [d.id, i]));
  for (const d of decks) di.has(d.id) ? (DECKS[di.get(d.id)] = d) : DECKS.push(d);
  saveDecks();
  const ri = new Map(RECS.map((r, i) => [r.id, i]));
  for (const r of recs) ri.has(r.id) ? (RECS[ri.get(r.id)] = r) : RECS.push(r);
  saveRecs();
  if (typeof Own !== 'undefined') Own.merge(j && j.own);
  rerender();
  return { decks: decks.length, recs: recs.length };
}
const bkErr = e => (e && e.code === 'offline' ? '通信できません' : /too large/.test((e && e.message) || '') ? '大きすぎて保存できません（5MBまで）' : '失敗しました');
async function backupInfo() {
  const r = await SB.rpc('backup_info', {});
  return Array.isArray(r) && r[0] ? r[0] : null;
}
async function backupSave(source) {
  const o = { v: LOCAL_V, at: new Date().toISOString(), decks: DECKS, recs: RECS, ...(typeof Own === 'undefined' ? {} : { own: Own.pack() }) }; /* own … 持っている枚数（16p-own.js） */
  if (new Blob([JSON.stringify(o)]).size > MAX_BACKUP) throw new Error('too large');
  return SB.rpc('save_backup', { p_data: o, p_source: source });
}
async function backupLoad() {
  const j = await SB.rpc('load_backup', {});
  if (!j || typeof j !== 'object' || j.v !== LOCAL_V) throw new Error('バックアップがありません');
  return j;
}
/* バックアップの画面（ユーザー用アプリのヘッダーから。管理者用アプリは「データ」の中に同じものを出す） */
function backupBox() {
  return `<div class="box mt6"><h3 class="mb6">サーバーのバックアップ</h3>
<p class="mute fs14">デッキ・対戦記録${typeof Own === 'undefined' ? '' : '・持っている枚数'}を、サーバーに1つだけ保存できます。もう一度保存すると、前のバックアップは上書きされます。${CFG.app === 'admin' ? '保存すると、同じアカウントでユーザー用アプリを開いたときに取り込めます。' : ''}</p>
<p id="bkinfo" class="mute fs14">確認中…</p>
<div class="row"><button type="button" id="bksave" class="pri">${CFG.app === 'admin' ? 'ユーザー用アプリへ送る（保存）' : 'バックアップする'}</button><button type="button" id="bkload">バックアップから戻す</button></div>
<p id="bkmsg" class="mute"></p></div>`;
}
async function backupBind() {
  const info = $('#bkinfo'),
    msg = $('#bkmsg');
  const show = i =>
    (info.textContent = i ? `前回：${fmtDate(i.updated_at)}（${i.source === 'admin' ? '管理者用アプリから' : 'ユーザー用アプリから'}）` : 'まだバックアップはありません');
  try {
    show(await backupInfo());
  } catch (e) {
    info.textContent = 'バックアップを確認できませんでした：' + bkErr(e);
  }
  $('#bksave').onclick = async () => {
    $('#bksave').disabled = true;
    try {
      await backupSave(CFG.app === 'admin' ? 'admin' : 'app');
      msg.textContent = `デッキ${DECKS.length}個・対戦記録${RECS.length}件を保存しました`;
      show(await backupInfo());
    } catch (e) {
      msg.textContent = '保存できませんでした：' + bkErr(e);
    } finally {
      $('#bksave').disabled = false;
    }
  };
  $('#bkload').onclick = async () => {
    let j;
    try {
      j = await backupLoad();
    } catch (e) {
      return (msg.textContent = e.message === 'バックアップがありません' ? e.message : '読み込めませんでした：' + bkErr(e));
    }
    const nd = Array.isArray(j.decks) ? j.decks.length : 0,
      nr = Array.isArray(j.recs) ? j.recs.length : 0;
    confirmDlg(`バックアップのデッキ${nd}個・対戦記録${nr}件を読み込みます。同じものはバックアップの内容で上書きし、ほかはそのまま残します。よろしいですか？`, () => {
      const n = mergeLocal(j);
      store.set('vbsim.bkSeen', j.at || '');
      toast(`デッキ${n.decks}個・対戦記録${n.recs}件を読み込みました`);
    });
  };
}
function backupDlg() {
  openDlg(`<h3>バックアップ</h3>${backupBox()}<div class="row mt6"><button value="close">閉じる</button></div>`, () => {});
  backupBind();
}
/* もう一方のアプリ（ユーザー用⇔管理者用）から保存したバックアップがあれば、取り込むか聞く（1回だけ）
   同じアカウントで両方のアプリを使う人（管理者）が、デッキを行き来させられるように */
async function backupOffer() {
  if (!navigator.onLine) return;
  try {
    const i = await backupInfo();
    const mine = CFG.app === 'admin' ? 'admin' : 'app';
    if (!i || i.source === mine) return;
    const j = await backupLoad();
    if (!j.at || store.get('vbsim.bkSeen', '') === j.at) return;
    store.set('vbsim.bkSeen', j.at);
    const nd = Array.isArray(j.decks) ? j.decks.length : 0,
      nr = Array.isArray(j.recs) ? j.recs.length : 0;
    const from = i.source === 'admin' ? '管理者用アプリ' : 'ユーザー用アプリ';
    confirmDlg(`${from}で保存したデッキ${nd}個・対戦記録${nr}件があります（${fmtDate(i.updated_at)}）。このアプリに取り込みますか？`, () => {
      const n = mergeLocal(j);
      toast(`デッキ${n.decks}個・対戦記録${n.recs}件を取り込みました`);
      rerender();
    });
  } catch (e) {}
}

/* プロフィール：画像（16o-avatar.js）と表示名を自分で変える */
function renameDlg() {
  openDlg(
    `<h3>プロフィール</h3>
${Avatar.editH()}
<label>表示名（1〜20文字）<input id="rnname" maxlength="20" autocomplete="nickname"></label>
<p id="rnmsg" class="mute"></p>
<div class="row"><button type="button" id="rnok" class="pri">名前を変える</button><button value="close">閉じる</button></div>`,
    () => {},
  );
  Avatar.bind(renameDlg);
  $('#rnname').value = (ME && ME.display_name) || '';
  $('#rnok').onclick = async () => {
    const v = $('#rnname').value.replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
    if (v.length < 1 || v.length > 20) return ($('#rnmsg').textContent = '1〜20文字にしてください');
    $('#rnok').disabled = true;
    try {
      const name = await SB.rpc('set_display_name', { p_name: v });
      ME.display_name = String(name || v).slice(0, 20);
      store.set(PROF_KEY, ME);
      renderWho();
      dlg.close();
      toast('表示名を変えました');
    } catch (e) {
      $('#rnmsg').textContent = '変えられませんでした：' + bkErr(e);
      $('#rnok').disabled = false;
    }
  };
}
document.addEventListener('click', e => {
  if (e.target.closest('#rnopen')) renameDlg();
});

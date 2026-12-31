/* 全部のゲームで共用（ユーザー用だけ）— 16n-friend.js
 * フレンド：アカウントのある人は、はじめから全員フレンド（「フレンド」タブ）
 *   ・いまオンラインか・対戦中か ／ 対戦に誘う（ルームIDを打たずに参加できる） ／ デッキを送る・受け取る ／ オンライン対戦の回数 ／ 並べ替え・お気に入り（上に固定。サーバーに残し、全部のゲームで共通）
 *   ・「誘う」は、アプリ内のお知らせ（friend_invite）か、SNS（共有シート。ルームに入れるリンク #room=ルームID を送る）。リンクを開くと、使うデッキを選んで参加できる。入れるのはアカウントのある人だけ
 *   ・開いている間、20秒ごとに friend_tick を呼ぶ（いることを知らせて、届いた誘いとデッキの数を受け取る）
 *   ・「オンライン状態を隠す」（設定の中）：サーバーが状態を残さず、だれにも教えない
 * サーバーから届く名前・デッキは、ほかの人が書いた「データ」：esc() を通し、形を確かめてから使う（supabase/migrations の friends） */
const Friend = (() => {
  const TICK = 20 * 1000, HAS_DECK = !!document.getElementById('v-decks'); // オートリカは、デッキを組まない
  const uuid = v => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v);
  const game = CFG.game || 'app', txt = (v, n, d = '') => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n) || d, num = v => (Number.isInteger(v) && v > 0 ? v : 0);
  let L = null, decks = [], inv = [], nDeck = 0, hide = !!store.get('friend.hide', false), err = '', sort = store.get('friend.sort', 'on'), busy = false, last = 0, joining = null, link = null, linkN = 0; // link … リンク（#room=）で届いた誘い、linkN … デッキの用意ができるのを待った秒数 ／ joining … 参加しようとしている誘い（断られた時は、選び直してもう一度参加できるように残す）
  const gone = new Map(), sent = new Map(), over = new WeakSet(); // ことわった誘い（いつまで出さないか）・誘った人（{ ルーム, いつ }）・結果を送った試合
  /* 「誘う」ボタン：誘ってすぐ（20秒）は押せない。そのあとは、同じルームでも「もう一度誘う」。ルームが変わったら、はじめから */
  const invSt = f => { const x = sent.get(f.id), S = Online.state; return !x || S?.phase !== 'wait' || x.code !== S.code ? 0 : Date.now() - x.at < 20000 ? 1 : 2; };
  const appOf = id => CFG.apps.find(a => a.id === id), ready = () => typeof ME !== 'undefined' && !!ME && !!SB.session && navigator.onLine;
  /* オンライン対戦の回数：{ ゲーム: 回数 }。前の版のサーバーなら、このゲームの分だけ */
  const cntOf = x => (x.n && typeof x.n === 'object' ? Object.fromEntries(CFG.apps.map(a => [a.id, num(x.n[a.id])]).filter(y => y[1])) : { [game]: num(x.w) + num(x.l) + num(x.d) }), sumOf = f => Object.values(f.n).reduce((a, b) => a + b, 0), hereOf = f => f.n[game] || 0;
  const why = e => (e?.code === 'offline' ? '通信できません。電波のよいところでもう一度試してください' : /could not find/i.test(e?.message || '') ? 'フレンド機能はまだ準備中です' : '');
  const inMatch = () => view === 'game' && !!G && !G.over && !G.online?.ended;
  const setHide = v => { if (hide !== !!v) { hide = !!v; store.set('friend.hide', hide); if (view === 'set') renderSettings(); } };

  async function tick() {
    if (!ready() || document.visibilityState !== 'visible' || Date.now() - last < 1500) return; last = Date.now();
    try {
      const r = await SB.rpc('friend_tick', { p_game: game, p_playing: inMatch() }); if (!r || typeof r !== 'object') return;
      setHide(r.hide === true); nDeck = num(r.decks);
      inv = (Array.isArray(r.inv) ? r.inv : []).slice(0, 20).filter(x => x && uuid(x.from) && /^[A-HJ-NP-Z2-9]{6}$/.test(x.code) && appOf(x.game)).map(x => ({ from: x.from, name: txt(x.name, 20, 'フレンド'), game: x.game, code: x.code }));
      paint();
    } catch (e) {}
    if (view === 'friend') load();
  }
  async function load() {
    if (busy || !ready()) return; busy = true;
    try {
      const r = await SB.rpc('friend_list', { p_game: game }); err = '';
      L = (Array.isArray(r?.list) ? r.list : []).slice(0, 500).filter(x => x && uuid(x.id)).map(x => ({ id: x.id, name: txt(x.name, 20, '名前なし'), on: x.on === true, playing: x.playing === true, game: appOf(x.game) ? x.game : '', fav: x.fav === true, n: cntOf(x) }));
      decks = HAS_DECK ? (Array.isArray(r?.decks) ? r.decks : []).slice(0, 50).filter(x => x && uuid(x.id) && x.data && typeof x.data === 'object').map(x => ({ id: x.id, from: txt(x.from, 20, 'フレンド'), name: txt(x.name, 40, '無題'), data: x.data })) : [];
      nDeck = decks.length; setHide(r?.hide === true);
    } catch (e) { err = why(e) || 'フレンドを読み込めませんでした'; }
    busy = false; render(); paint(); if (L && (await Avatar.load(L.map(x => x.id)))) render();
  }

  /* ---------- 「フレンド」タブ ---------- */
  const stOf = f => (!f.on ? 'オフライン' : (f.playing ? '対戦中' : 'オンライン') + (f.game && f.game !== game ? `（${appOf(f.game).name}）` : ''));
  /* 対戦回数：合計・いま開いているアプリ・その他（ゲームごとの内わけは、行を押すと出る） */
  const cntH = f => `<div class="fc" role="group" aria-label="対戦回数">${[['合計', sumOf(f)], [appOf(game).name, hereOf(f)], ['その他', sumOf(f) - hereOf(f)]].map(([k, n]) => `<span>${esc(k)}<b>${n}回</b></span>`).join('')}</div>`;
  function render() {
    const el = $('#friends'); if (!el || view !== 'friend') return;
    const S = Online.state, wait = S?.phase === 'wait' && S.role === 'host';
    /* お気に入り → 選んだ並べ方。同じなら、サーバーから届いた順（オンライン → 最後にいた時が新しい人）のまま */
    const rows = (L || []).slice().sort((a, b) => b.fav - a.fav || (sort === 'cnt' ? hereOf(b) - hereOf(a) || sumOf(b) - sumOf(a) : b.on - a.on || a.playing - b.playing));
    const h = `${err ? `<p class="bad m0">${esc(err)}</p>` : ''}${hide ? '<p class="mute m0">オンライン状態を隠しています（「設定」で変えられます）</p>' : ''}
${wait ? `<p class="m0">ルーム ${esc(S.code)} で待っています。「誘う」を押すと、相手に届きます</p>` : ''}
${decks.length ? `<h3>届いたデッキ</h3><div class="frl">${decks.map(d => `<div class="fr"><div class="fi"><b>${esc(d.name)}</b><small>${esc(d.from)} さんから</small></div><div class="fb"><button type="button" class="pri" data-fr="take" data-id="${d.id}">受け取る</button><button type="button" data-fr="drop" data-id="${d.id}">いらない</button></div></div>`).join('')}</div><h3>フレンド</h3>` : ''}
${!L ? (err ? '' : '<p class="mute m0">読み込み中…</p>') : rows.length ? `<div class="mute vcnt">フレンド : ${rows.length}人　お気に入り : ${rows.filter(f => f.fav).length}人</div><div class="rtabs frs" role="group" aria-label="並べ替え">${[['on', 'オンライン'], ['cnt', '対戦回数']].map(([k, t]) => `<button type="button" data-frs="${k}" aria-pressed="${sort === k}"${sort === k ? ' class="on"' : ''}>${t}</button>`).join('')}</div><div class="frl">${rows.map(f => `<div class="fr fo${f.on ? ' on' : ''}${f.playing ? ' busy' : ''}" data-fid="${f.id}">${Avatar.html(f.id, f.name)}<div class="fi"><button type="button" class="fn" data-fr="fav" data-id="${f.id}">${f.fav ? '<i aria-label="お気に入り">★</i>' : ''}${esc(f.name)}</button><small>${esc(stOf(f))}</small></div><div class="fb"><button type="button" class="pri" data-fr="invite" data-id="${f.id}"${invSt(f) === 1 ? ' disabled' : ''}>${['誘う', '誘いました', 'もう一度誘う'][invSt(f)]}</button>${HAS_DECK ? `<button type="button" data-fr="deck" data-id="${f.id}">デッキを送る</button>` : ''}</div>${cntH(f)}</div>`).join('')}</div>` : '<p class="mute m0">まだほかの人がいません</p>'}`;
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  }
  /* フレンドの行を押した時（「誘う」「デッキを送る」のほかは、どこでも）：対戦回数と、お気に入りに入れる・外す */
  function favDlg(f) {
    openDlg(`<h3 class="frh">${Avatar.html(f.id, f.name)}${esc(f.name)}</h3><b>対戦回数</b><dl class="rinfo frn">${CFG.apps.filter(a => a.id === game || f.n[a.id]).map(a => `<dt>${esc(a.name)}</dt><dd>${f.n[a.id] || 0}回</dd>`).join('')}<dt class="all">合計</dt><dd class="all">${sumOf(f)}回</dd></dl><div class="row wrapb"><button value="ok" class="pri">${f.fav ? 'お気に入りから外す' : '★ お気に入りに入れる'}</button><button value="no">閉じる</button></div>`, async v => {
      if (v !== 'ok') return; const on = !f.fav;
      try { await SB.rpc('friend_fav', { p_to: f.id, p_on: on }); const x = L.find(y => y.id === f.id); if (x) x.fav = on; toast(on ? `${f.name} さんをお気に入りに入れました` : `${f.name} さんをお気に入りから外しました`); render(); } catch (e) { toast(why(e) || '変えられませんでした。もう一度試してください'); }
    });
  }
  /* 新着の数（タブ）と、誘いのお知らせ（画面の上。対戦中・ルームにいる間は出さない） */
  const live = () => (link ? [link] : []).concat(inv.filter(x => !(gone.get(x.from + x.code) > Date.now()) && x.code !== link?.code));
  function paint() {
    const b = document.querySelector('#nav [data-view="friend"]'), n = live().length + (HAS_DECK ? nDeck : 0); let s = b?.querySelector('.nbdg');
    if (b && n) { if (!s) { s = document.createElement('span'); s.className = 'nbdg'; b.appendChild(s); } s.textContent = n > 99 ? '99+' : n; s.setAttribute('aria-label', `新着${n}件`); } else s?.remove();
    let el = $('#frbar'); const x = inMatch() || Online.active() || G?.tut ? null : live()[0]; if (!x) return void el?.remove();
    if (!el) { el = document.createElement('div'); el.id = 'frbar'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    const here = x.game === game, h = `${x === link ? `<div>対戦に誘われています（ルーム ${esc(x.code)}）</div>` : `${Avatar.html(x.from, x.name)}<div>${esc(x.name)} さんが${here ? '' : `「${esc(appOf(x.game).name)}」で`}対戦に誘っています</div>`}<button type="button" class="pri" data-fr="${here ? 'join' : 'go'}">${here ? '参加する' : '開く'}</button><button type="button" data-fr="no">ことわる</button>`;
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } el.dataset.k = x.from + x.code;
  }

  /* ---------- 対戦に誘う・参加する ---------- */
  /* オンライン対戦の準備の画面にして、使うデッキ（機士）を選んでもらう */
  function choose(msg, btns, go) {
    const m = document.querySelector('[name=mode][value=online]'); if (!m) return; m.checked = true; Online.clearErr(); show('play');
    const s = $('#sd0'); if (!s.options.length) return toast(`先に${ON_WHAT}を用意してください`);
    openDlg(`<h3>${esc(msg)}</h3><label>使う${esc(ON_WHAT)}<select id="frdk">${s.innerHTML}</select></label><div class="row wrapb">${btns}<button value="no">やめる</button></div>`, v => {
      if (v !== 'ok' && v !== 'sns') return; s.value = $('#frdk').value; s.dispatchEvent(new Event('change', { bubbles: true })); go(v);
    });
    $('#frdk').value = s.value;
  }
  async function sendInv(f) {
    try { await SB.rpc('friend_invite', { p_game: game, p_to: f.id, p_code: Online.state.code }); Push.invite(f.id); sent.set(f.id, { code: Online.state.code, at: Date.now() }); setTimeout(render, 20500); toast(`${f.name} さんを誘いました`); } catch (e) { toast(why(e) || '誘えませんでした。もう一度試してください'); }
    render();
  }
  const BTNS = '<button value="ok" class="pri">アプリ内で誘う</button><button value="sns" class="pri">SNSで誘う</button>';
  /* SNSで誘う：共有シートは、押した直後でないと開けないので、ルームができてから「送る」を押してもらう */
  function sns() {
    const c = Online.state?.phase === 'wait' && Online.state.role === 'host' && Online.state.code; if (!c) return;
    const t = `「${appOf(game)?.name || CFG.name || 'バボカ'}」で対戦しよう！\nルームID：${c}（ルームを作ってから30分以内）\n${new URL('.', location.href).href.split('#')[0]}#room=${c}`;
    openDlg(`<h3>SNSで誘う</h3><p class="frmsg">${esc(t)}</p><p class="mute m0">リンクから参加できます（アカウントを持っている人だけ）</p><div class="row wrapb"><button type="button" class="pri" id="frsend">${navigator.share ? 'アプリを選んで送る' : '文章をコピー'}</button>${navigator.share ? '<button type="button" id="frcopy">文章をコピー</button>' : ''}<button value="no">閉じる</button></div>`);
    const copy = () => copyCode(t, '文章');
    $('#frsend').onclick = async () => { if (!navigator.share) return copy(); try { await navigator.share({ text: t }); } catch (e) { if (e?.name !== 'AbortError') copy(); } };
    if ($('#frcopy')) $('#frcopy').onclick = copy;
  }
  function invite(f) {
    const S = Online.state;
    if (Online.active()) return S.phase === 'wait' && S.role === 'host' ? openDlg(`<h3>${esc(f.name)} さんを対戦に誘う</h3><p class="m0">ルーム ${esc(S.code)}</p><div class="row wrapb">${BTNS}<button value="no">やめる</button></div>`, v => { if (v === 'ok') sendInv(f); else if (v === 'sns') setTimeout(sns); }) : toast('いまは誘えません（ルームに入っています）');
    if (G && !G.over && !G.online?.ended) return toast('途中の試合があります。「対戦終了」してから誘ってください');
    choose(`${f.name} さんを対戦に誘う`, BTNS, async v => { await Online.create(); if (Online.state?.phase === 'wait') v === 'sns' ? sns() : sendInv(f); });
  }
  /* ことわった誘いは出さない。サーバーから消えたあとに、同じルームから誘い直された時は、また出す */
  const drop = x => { if (x === link) { link = null; return paint(); } const k = x.from + x.code; gone.set(k, Infinity); paint(); SB.rpc('friend_invite_del', { p_from: x.from }).then(() => gone.set(k, Date.now() + 30000)).catch(() => {}); };
  function join(x) {
    if (G && !G.over && !G.online?.ended) return toast('途中の試合があります。「対戦終了」してから参加してください');
    choose(x === link ? `対戦に参加（ルーム ${x.code}）` : `${x.name} さんとの対戦に参加`, '<button value="ok" class="pri">参加する</button>', async () => { const c = $('#oncode'); if (!c) return; c.value = x.code; joining = x; await Online.join(); });
  }

  /* ---------- デッキを送る・受け取る ---------- */
  function deckDlg(f) {
    const D = DECKS.filter(d => Object.keys(d.cards || {}).length); if (!D.length) return toast('送れるデッキがありません');
    openDlg(`<h3>${esc(f.name)} さんにデッキを送る</h3><label>デッキ<select id="frdk">${D.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}</select></label><div class="row"><button value="ok" class="pri">送る</button><button value="no">やめる</button></div>`, async v => {
      if (v !== 'ok') return; const d = normDeckIn(D.find(x => x.id === $('#frdk').value)); if (!d) return;
      try { await SB.rpc('friend_deck_send', { p_game: game, p_to: f.id, p_name: txt(d.name, 40, '無題'), p_data: { cards: d.cards, ...(d.key ? { key: d.key } : {}), ...(d.roles ? { roles: d.roles } : {}) } }); toast(`${f.name} さんに「${d.name}」を送りました`); } catch (e) { toast(why(e) || (/full/.test(e?.message || '') ? '相手がまだ受け取っていないデッキが多いので、送れませんでした' : '送れませんでした')); }
    });
  }
  async function deckDone(x, take) {
    if (take && !DECKS.some(d => d.id === 'fr-' + x.id)) {
      const d = normDeckIn({ ...x.data, id: 'fr-' + x.id, name: `（${x.from.slice(0, 12)}）${x.name}`, updated: Date.now(), order: undefined }); if (!d || !Object.keys(d.cards).length) return toast('このデッキは読み込めませんでした');
      DECKS.push(d); saveDecks(); noteNewDecks([d.id]); toast(`デッキ「${d.name}」を受け取りました`);
    }
    decks = decks.filter(y => y !== x); nDeck = decks.length; render(); paint();
    try { await SB.rpc('friend_deck_done', { p_id: x.id }); } catch (e) {}
  }

  /* ---------- 戦績：オンライン対戦の決着がついたら、自分の結果を1回だけ送る（playTick から） ---------- */
  function result() {
    if (!G?.online || !G.over || G.quit || over.has(G)) return; const t = Online.state?.topic, w = G.over.winner; if (!t) return; over.add(G);
    const p = { p_game: game, p_topic: t, p_no: Online.state.no || 1, p_res: w === 2 ? 'draw' : w === G.online.me ? 'win' : 'lose' }; SB.rpc('friend_result_no', p).catch(() => setTimeout(() => SB.rpc('friend_result_no', p).catch(() => {}), 4000));
  }
  async function toggleHide() {
    const v = !hide;
    try { await SB.rpc('friend_set_hide', { p_hide: v }); setHide(v); toast(v ? 'オンライン状態を隠しました' : 'オンライン状態が見えるようになりました'); if (!v) { last = 0; tick(); } } catch (e) { toast(why(e) || '変えられませんでした。もう一度試してください'); }
  }

  document.addEventListener('click', e => {
    if (e.target.closest('#sethide')) return void toggleHide();
    const o = e.target.closest('[data-frs]'); if (o) { sort = o.dataset.frs; store.set('friend.sort', sort); return render(); }
    const b = e.target.closest('[data-fr]'); if (!b) { const r = !e.target.closest('.fb') && e.target.closest('[data-fid]'), f = r && L?.find(x => x.id === r.dataset.fid); return f && void favDlg(f); } const k = b.dataset.fr, id = b.dataset.id;
    if (['join', 'go', 'no'].includes(k)) { const x = live().find(y => y.from + y.code === $('#frbar')?.dataset.k); if (!x) return paint(); return k === 'no' ? drop(x) : k === 'go' ? goApp(appOf(x.game).url) : join(x); }
    if (k === 'take' || k === 'drop') { const x = decks.find(d => d.id === id); return x && void (k === 'take' ? deckDone(x, true) : confirmDlg(`「${x.name}」を受け取らずに消しますか？`, () => deckDone(x))); }
    const f = L?.find(x => x.id === id); if (f) k === 'deck' ? deckDlg(f) : k === 'fav' ? favDlg(f) : invite(f);
  });
  /* SNS のリンク（#room=ルームID）で開いた時。ログインの画面をはさんでも、住所に残っているので読める */
  const hashIn = () => { const m = /^#room=([A-HJ-NP-Z2-9]{6})$/.exec(location.hash); if (m) { link = { from: '', name: '', game, code: m[1] }; linkN = 0; } }; // 画面に出すのは linkTick から（読み込み中は、まだ Online がない）
  function linkTick() {
    if (!link || !ready()) return; if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (Online.state?.code === link.code && Online.active() && Online.state.role === 'host') { link = null; return paint(); } // 自分のルーム
    if (linkN < 0 || inMatch() || Online.active() || G?.tut || document.querySelector('dialog[open]')) return;
    if (view === 'play' && $('#sd0')?.options.length) { linkN = -1; join(link); } else if (++linkN > 30) linkN = -1; // 開かなくても、画面の上のお知らせから参加できる
  }
  hashIn(); window.addEventListener('hashchange', hashIn);
  setInterval(tick, TICK); const first = setInterval(() => { if (ready()) { clearInterval(first); tick(); } }, 1000);
  setInterval(() => { linkTick(); if (joining && Online.state?.phase === 'play') { drop(joining); joining = null; } if (inv.length || link) paint(); }, 1000); // 対戦を始めた・終えた時に、お知らせを出し直す
  document.addEventListener('visibilitychange', tick);
  return { open() { render(); load(); }, sns, result, get hide() { return hide; } };
})();

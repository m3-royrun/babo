/* 全部のゲームで共用（ユーザー用だけ）— 16u-push.js：スマホへの通知（いまは「対戦の誘い」だけ）
 *   Push.open()  … 「通知」の画面（ゲームは「設定」の中、ホームはいちばん下のボタン）。はじめに本人が「受け取る」を押した時だけ始まる
 *   Push.on()    … この端末で、いまのアカウントが受け取っているか ／ Push.app() … そのうち、いま開いているゲームの分を受け取っているか
 *   どのアプリの通知を受け取るかは、端末ごとにサーバー（push_subs の mute）が覚える（0041_push_mute）。端末の控えは、画面に出すためだけ
 *   Push.bye()   … ログアウトの前に、この端末への通知を止める
 * 通知を出すのは push/sw.js、送るのは Edge Function の push（supabase/functions/push）、送り先の表は push_subs（0040_push）
 * iPhone は、ホーム画面に追加したアプリだけが受け取れる（iOS 16.4 から） */
const Push = (() => {
  const base = new URL('push/', new URL(CFG.home, location.href)).href,
    KEY = `babo:${CFG.env}:push`; /* 受け取っているアカウント（全部のゲームで共通） */
  const GAMES = ['app', 'horo', 'niji', 'autorica', 'naruto']; /* 対戦の誘いがあるゲーム */
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && isSecureContext;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const kept = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const keep = v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} };
  const muted = () => { try { return JSON.parse(localStorage.getItem(KEY + ':mute')) || []; } catch (e) { return []; } };
  const setMute = v => { const m = Array.isArray(v) ? v.filter(x => GAMES.includes(x)) : []; try { localStorage.setItem(KEY + ':mute', JSON.stringify(m)); } catch (e) {} return m; };
  const on = () => can && Notification.permission === 'granted' && !!ME && kept() === ME.login_id;
  const app = () => on() && !muted().includes(CFG.game || 'app');
  /* 選べるアプリ：自分が入れて、いま遊べるものだけ */
  const list = () => shownApps().filter(a => GAMES.includes(a.id) && !isClosed(a.id));
  const reg = async () => (await navigator.serviceWorker.getRegistration(base)) || null;
  const sub = async () => (await reg())?.pushManager.getSubscription() || null;
  const redraw = () => { if (typeof renderSettings === 'function' && view === 'set') renderSettings(); };
  const put = s => { const k = s.toJSON().keys || {}; return SB.rpc('push_sub_put', { p_endpoint: s.endpoint, p_p256dh: k.p256dh, p_auth: k.auth }); };
  /* service worker が動き出すのを待つ */
  const ready = r => new Promise((ok, ng) => {
    if (r.active) return ok(r);
    const w = r.installing || r.waiting; if (!w) return ng(new Error('sw'));
    w.addEventListener('statechange', () => (w.state === 'activated' ? ok(r) : w.state === 'redundant' && ng(new Error('sw'))));
  });
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function start() {
    if ((await Notification.requestPermission()) !== 'granted') return 'no'; /* 押した直後に聞く（あとだと、出ない端末がある） */
    const r = await ready(await navigator.serviceWorker.register(base + 'sw.js', { scope: base, updateViaCache: 'none' })),
      { key } = await SB.fn('push', { action: 'key' }), opt = { userVisibleOnly: true, applicationServerKey: bytes(key) };
    let s;
    try { s = await r.pushManager.subscribe(opt); } catch (e) { const o = await r.pushManager.getSubscription(); if (!o) throw e; await o.unsubscribe(); s = await r.pushManager.subscribe(opt); } // 前の鍵で始めていた時は、やり直す
    await put(s); keep(ME.login_id); setMute(await SB.rpc('push_sub_app', { p_endpoint: s.endpoint })); return 'ok';
  }
  async function stop() {
    const s = await sub(); keep(null); if (!s) return;
    await Promise.allSettled([SB.rpc('push_sub_del', { p_endpoint: s.endpoint }), s.unsubscribe()]);
  }
  /* ログアウトの前。つながらなくても、3秒で先へ進む */
  const bye = () => (on() ? Promise.race([stop().catch(() => {}), new Promise(r => setTimeout(r, 3000))]) : Promise.resolve());
  const why = e => (e?.code === 'offline' ? '通信できません。電波のよいところでもう一度試してください' : /could not find|not found/i.test(e?.message || '') || e?.status === 404 ? '通知の機能はまだ準備中です' : 'うまくいきませんでした。もう一度試してください');
  function open() {
    const say = (h, b = '') => openDlg(`<h3>通知</h3>${h}<div class="row wrapb">${b}<button value="no">閉じる</button></div>`);
    if (!can) return say(ios ? '<p class="m0">iPhone・iPad で通知を受け取るには、ホーム画面に追加したアプリから開いてください（iOS 16.4 以上）。</p><p class="mute m0">Safari の共有ボタン →「ホーム画面に追加」で追加できます。</p>' : '<p class="m0">このブラウザでは、通知を受け取れません。</p>');
    if (Notification.permission === 'denied') return say('<p class="m0">通知が「許可しない」になっています。</p><p class="mute m0">端末の設定の「通知」で、このアプリの通知を許可してから、もう一度開いてください。</p>');
    const now = on();
    say(now ? `<p class="m0">フレンドから対戦に誘われた時に、お知らせするアプリを選べます（この端末だけの設定）。</p><div class="psl">${list().map(a => `<label><img src="${esc(a.icon)}" alt=""><span>${esc(a.name)}</span><input type="checkbox" data-ps="${esc(a.id)}"${muted().includes(a.id) ? '' : ' checked'}></label>`).join('')}</div>` : '<p class="m0">フレンドから対戦に誘われた時に、この端末にお知らせします。アプリを閉じていても届きます。</p>', now ? '<button type="button" class="pri" id="pstest">ためしに送る</button><button type="button" id="psoff">すべて止める</button>' : '<button type="button" class="pri" id="pson">通知を受け取る</button>');
    const boxes = () => [...document.querySelectorAll('[data-ps]')], paint = m => boxes().forEach(b => (b.checked = !m.includes(b.dataset.ps)));
    boxes().forEach(b => (b.onchange = async () => {
      const v = b.checked; b.disabled = true;
      try { const s = await sub(); if (!s) throw new Error('no sub'); paint(setMute(await SB.rpc('push_sub_app', { p_endpoint: s.endpoint, p_game: b.dataset.ps, p_on: v }))); } catch (e) { b.checked = !v; toast(why(e)); }
      b.disabled = false; redraw();
    }));
    const act = (id, f) => { const b = $(id); if (b) b.onclick = async () => { b.disabled = true; try { await f(); } catch (e) { toast(why(e)); } b.disabled = false; redraw(); }; };
    act('#pson', async () => { const r = await start(); dlg.close(); if (r === 'ok') { toast('通知を受け取るようにしました'); open(); } else toast('通知が許可されませんでした'); });
    act('#psoff', async () => { await stop(); dlg.close(); toast('この端末への通知を止めました'); });
    act('#pstest', async () => { const s = await sub(), r = s && (await SB.fn('push', { action: 'test', endpoint: s.endpoint })); toast(r?.sent ? '送りました。少し待つと届きます' : '送れませんでした。10秒ほど待ってから、もう一度押してください'); });
  }
  /* 誘った時に、相手の端末にも知らせる（届かなくても、アプリの中のお知らせは出る） */
  const invite = to => SB.fn('push', { action: 'invite', to }).catch(() => {});
  /* 開いた時に1回：端末の側で送り先が変わっていたら、入れ直す */
  const t = setInterval(async () => {
    if (!ME || !SB.session || !navigator.onLine) return; clearInterval(t); if (!on()) return;
    try { const s = await sub(); if (s) { await put(s); setMute(await SB.rpc('push_sub_app', { p_endpoint: s.endpoint })); } else keep(null); redraw(); } catch (e) {}
  }, 3000);
  document.addEventListener('click', e => { if (e.target.closest('#setpush')) open(); });
  return { open, on, app, bye, invite };
})();

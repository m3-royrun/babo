/* 六刻の魔宴 — app.js：ログイン（00-auth.js）とゲーム（game.js）をつなぐ */
/* 00-auth.js が見る名前（対戦中は「調整中」に切りかえず、対戦画面から出たあとにする） */
Object.defineProperty(window, 'view', { get: () => (document.body.classList.contains('ingame') ? 'game' : 'play') });
function backupOffer() {}
$('#home').href = CFG.home;
keepFresh(() => !document.body.classList.contains('ingame') && !document.querySelector('#modal.on,#zoom.on'));
authCheck();

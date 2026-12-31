/* ホームの共通部品（ユーザー用のホームと管理者用ホーム） */
/* 共用ファイル（ダイアログ・表示名）が使う名前 */
let G = null;
function backupOffer() {}
/* やめたゲーム（まべるーむ・嘘つきのリボン・氷点・おばけ横丁）が端末に残した控えを消す。ホームを開いた時に毎回見る（無ければ何もしない） */
(async () => {
  const env = CFG.env === 'dev' ? 'dev' : 'prod', old = ['marvel', 'marvel-admin', 'biel', 'hyoten', 'obake'].map(a => `babo:${env}:${a}:`), mine = k => old.some(o => k.startsWith(o));
  try {
    Object.keys(localStorage).filter(mine).forEach(k => localStorage.removeItem(k));
    for (const o of old) for (const n of ['img', 'vbsim', 'online', 'learn']) indexedDB.deleteDatabase(o + n);
    if (window.caches) for (const k of await caches.keys()) if (mine(k)) await caches.delete(k);
    const at = ['marvel/', 'biel/', 'hyoten/', 'obake/'].map(a => new URL((CFG.app === 'admin' ? '../' : './') + a, location.href).href);
    if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) if (at.includes(r.scope)) await r.unregister();
  } catch {}
})();

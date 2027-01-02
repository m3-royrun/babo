/* 全部のゲームで共用 — push/sw.js：スマホへの通知を受け取って出す（アプリを閉じていても動く）
 * アプリ本体をキャッシュする sw.js とは別のもの。1つの端末で1つだけにして、同じ通知が何回も出ないようにする
 * 届くのは { t: 題名, b: 本文, u: 開く場所, g: 種類 }。開くのは、このアプリの中（ホームか、ルームに入れるリンク）だけ */
const HOME = new URL('../', self.registration.scope).href;
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try {
    d = e.data.json() || {};
  } catch (x) {}
  const u = /^(app|horo|niji|autorica|naruto)\/#room=[A-HJ-NP-Z2-9]{6}$/.test(d.u) ? d.u : '';
  e.waitUntil(
    self.registration.showNotification(str(d.t, 60) || 'ちゃむげーむ', {
      body: str(d.b, 160),
      icon: HOME + 'icons/icon-192.png',
      badge: HOME + 'icons/icon-192.png',
      tag: str(d.g, 20) || 'info',
      renotify: true,
      data: u,
      lang: 'ja',
    }),
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const to = HOME + (e.notification.data || ''),
    dir = to.split('#')[0];
  e.waitUntil(
    (async () => {
      const L = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => c.url.startsWith(HOME));
      /* そのゲームをもう開いていれば、それを前に出す（誘いは、画面の上のお知らせから参加できる。途中の対戦を閉じないように） */
      const c = L.find(x => x.url.split(/[?#]/)[0] === dir);
      if (c) return c.focus();
      return self.clients.openWindow(to);
    })(),
  );
});

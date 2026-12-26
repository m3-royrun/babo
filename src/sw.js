/* ばぼるーむ — sw.js（PWA：アプリ本体をキャッシュして、オフラインでも開けるようにする）
 * キャッシュするのは、このアプリ自身のファイルだけ。Supabase との通信（ログイン・マスタ）はキャッシュしない
 * （マスタは 02-data.js が端末に保存している） */
const VERSION = '%VERSION%';
const FILES = %FILES%;
/* はじめには取らず、使った時に控える大きい絵（1枚絵など。名前に中身の印が付いたもの） */
const LAZY = %LAZY%;
const FONT_CACHE = 'babo-fonts';

self.addEventListener('install', e => {
  /* 名前に中身の印（8けた）が付いた絵は、前の控えにあれば、それを写す（取り直さない） */
  const kept = f => (/\.[0-9a-f]{8}\.\w+$/.test(f) ? caches.match(f) : Promise.resolve());
  e.waitUntil(
    caches
      .open(VERSION)
      .then(c => Promise.all(FILES.map(f => kept(f).then(hit => (hit ? c.put(f, hit) : c.add(new Request(f, { cache: 'reload' })))))))
      .then(() => Promise.all(LAZY.map(f => caches.match(f).then(hit => hit && caches.open(VERSION).then(c => c.put(f, hit))))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', e => {
  const mine = VERSION.split(':').slice(0, 3).join(':') + ':';
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith(mine) && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  /* 文字（Google Fonts）：一度取ったものを使う */
  if (u.origin === 'https://fonts.googleapis.com' || u.origin === 'https://fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONT_CACHE).then(c =>
        c.match(r).then(
          hit =>
            hit ||
            fetch(r).then(res => {
              if (res.ok || res.type === 'opaque') c.put(r, res.clone());
              return res;
            }),
        ),
      ),
    );
    return;
  }
  if (u.origin !== location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!u.pathname.startsWith(scope.pathname)) return;
  /* 画面（HTML）は、端末やサーバーの控え（最大10分）を使わず、いつもネットから、だめならキャッシュ。そのほかはキャッシュから */
  if (r.mode === 'navigate') {
    /* 自分のページだけ（ホームや管理者用の下には、ほかのアプリのページもある） */
    if (u.pathname !== scope.pathname && u.pathname !== scope.pathname + 'index.html') return;
    e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => caches.match('index.html', { ignoreSearch: true }).then(x => x || caches.match('./'))));
    return;
  }
  e.respondWith(
    caches.match(r, { ignoreSearch: true }).then(
      hit =>
        hit ||
        fetch(r).then(res => {
          if (res.ok && LAZY.some(f => u.pathname.endsWith('/' + f))) {
            const c2 = res.clone();
            e.waitUntil(caches.open(VERSION).then(c => c.put(r, c2)).catch(() => {}));
          }
          return res;
        }),
    ),
  );
});

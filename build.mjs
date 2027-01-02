// バボカ — ビルド（追加のパッケージは使わない。node build.mjs で dist/ に下のアプリを全部作る）
//   dist/app/          本番・ユーザー用
//   dist/admin/        本番・管理者用（1つのアプリ。admin/ がバボカ、admin/horo/ などがほかのゲーム）
//   dist/dev/app/      開発・ユーザー用
//   dist/dev/admin/    開発・管理者用
//   dist/horo/         本番・ホロビート（ホロビートカードゲームの対戦シミュレーター）
//   dist/horo-admin/   前の場所。dist/admin/horo/ へ案内するだけ
//   dist/dev/horo/・dist/dev/horo-admin/  開発・ホロビート
//   dist/nyanko/・dist/nyanko-admin/  ドロボーにゃんこ（1人用のミニゲーム）と、その管理者用
//   dist/rokkoku/      六刻の魔宴（オリジナルの2人用カードゲーム）
//   dist/dev/ の下にも、同じもの（開発用）
//   dist/autorica/・dist/niji/ など  オートリカ（オートリカ）・にじなな（にじなな）。開発は dist/dev/ の下
//   dist/index.html・dist/dev/index.html  ホーム「ちゃむげーむ」（全部のゲームの入口。ここで1回ログインする）
// Supabase の URL と公開キー（publishable）は config/envs.json に書く。service role の鍵は絶対に入れない
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// アプリの版（直したら上げる。画面の左上に「Ver.」で出る）
const APP_VERSION = '1.39.0';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'dist');
const ENVS = JSON.parse(readFileSync(join(ROOT, 'config/envs.json'), 'utf8'));

// 共通と、管理者だけ・ユーザーだけのスクリプト（読み込む順）
const JS = {
  head: ['boot/00-config.js', 'boot/00-sb.js', 'shared/01-core.js', 'shared/01b-rand.js', 'shared/02b-master-common.js', 'shared/02-data.js', 'shared/03-ui-common.js', 'shared/03c-nav.js', 'shared/03b-dialog.js'],
  adminA: ['admin/04a-admin-common.js', 'admin/04-admin.js'],
  mid: [
    'shared/05a-sortable.js',
    'shared/05b-deck-common.js',
    'shared/05c-deck-image.js',
    'shared/05d-deck-many.js',
    'shared/05-deck.js',
    'shared/19-cardlist.js',
    'shared/19b-cardlist-common.js',
    'shared/06-records.js',
    'shared/07b-setup-common.js',
    'shared/07-setup.js',
    'shared/08-engine.js',
    'shared/09-skill-base.js',
    'shared/10-skill-run.js',
    'shared/11-skill-effects.js',
    'shared/12-skill-trigger.js',
    'shared/13-cpu.js',
    'shared/13b-cpu-deep.js',
    'shared/13c-cpu-net.js',
    'shared/13d-cpu-val.js',
    'shared/13e-cpu-valnet.js',
    'shared/16i-clock.js',
    'shared/16l-nofx.js',
    'shared/16k-fx.js',
    'shared/14b-fx.js',
    'shared/14c-fx-cards.js',
    'shared/16m-snd.js',
    'shared/14d-snd.js',
    'shared/16w-match-ui.js',
    'shared/14-render.js',
    'shared/15-input.js',
    'shared/16a-backup.js',
    'shared/16o-avatar.js',
    'shared/16b-deck-lock.js',
    'shared/16v-online-core.js',
    'shared/16c-online.js',
    'shared/16h-room.js',
    'shared/16d-dist.js',
    'shared/16e-changelog.js',
    'shared/16f-playlog.js',
    'shared/16g-playhist.js',
    'shared/16t-cpulv.js',
    'shared/16j-gaunt.js',
    'shared/18-learn-rec.js',
    'shared/18b-learn-send.js',
  ],
  adminB: ['shared/16b-localdata.js', 'admin/16-selftest.js', 'admin/18-learn.js', 'admin/20-publish.js', 'admin/22-dist.js', 'admin/23-changelog.js', 'admin/24-playlog.js', 'admin/25-back.js'],
  user: ['user/90-stubs.js', 'user/91-guide.js', 'shared/03e-guide.js', 'shared/03f-coach.js', 'user/92-tutor.js', 'shared/16u-push.js', 'shared/16n-friend.js', 'shared/16p-own.js', 'shared/16q-sync.js', 'shared/16r-merge.js'],
  tail: ['boot/00-auth.js', 'shared/17-main.js'],
};
const CSS = ['base', 'admin', 'deck', 'records', 'game', 'dialog', 'utils', 'chic', 'guide', 'auth'];

// 秘密の鍵が混ざっていないか確かめる（入っていたらビルドを止める）
function noSecrets(env, conf) {
  const bad = /service_role|sb_secret_/i;
  if (bad.test(conf.key)) throw new Error(`${env}: key に秘密の鍵が入っています`);
  if (conf.key.startsWith('eyJ')) {
    const p = JSON.parse(Buffer.from(conf.key.split('.')[1], 'base64url').toString());
    if (p.role !== 'anon') throw new Error(`${env}: key が anon ではありません`);
  }
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(conf.url)) throw new Error(`${env}: url の形がちがいます`);
}

function csp(conf, mirror) {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data: blob:",
    /* Supabase だけ（オンライン対戦の Realtime は同じ Supabase の wss://） */
    /* 本番の管理者用だけ、マスタを開発用にも反映するため開発用の Supabase（https）も足す */
    `connect-src ${conf.url} ${conf.url.replace(/^https:/, 'wss:')}${mirror ? ' ' + mirror.url : ''}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
}

/* ---------- 置き場所とリンク（ホーム「ちゃむげーむ」・ほかのアプリ・管理者用） ----------
 * ホーム … 環境のいちばん上（/ と /dev/） ／ ゲーム … app/・horo/ など
 * 管理者用は1つのアプリ：admin/ が管理者用ホーム、admin/app/・admin/horo/ などが各ゲームの管理（上のタブ #apps で切り替え） */
const MAKER = '株式会社タカラトミー';
const allApps = env => [{ id: 'app', name: 'バボカ' }, ...GAMES.filter(g => gameOn(g, env)).map(g => ({ id: g.id, name: g.name }))];
// カードのマスタを持たない、オリジナルのゲーム（solo … バックアップの一覧・更新履歴には出さない / log … プレイのログを残す（shared/16s-sololog.js。管理者用ホームの「ログ」に出る） / admin … 管理の画面の場所。なければ公開スイッチだけ）
// 本番にも載せる。見せたくない時は、管理者用ホームの公開スイッチで「限定公開（ゲームを隠す）」にする
const SOLO_GAMES = [
  { id: 'nyanko', name: 'ドロボーにゃんこ', solo: true, admin: 'nyanko-admin/' },
  { id: 'rokkoku', name: '六刻の魔宴', solo: true, log: true },
  { id: 'debate', name: 'こじつけ総選挙', solo: true },
];
const gameOn = (g, env) => (g.prod || env === 'dev') && existsSync(join(SRC, g.dir));
const adminPath = id => `admin/${id}/`;
// 1つのページ（at：環境の中での場所。例 'admin/horo/'）に渡す、共通の設定
function site(env, at, now, isAdmin) {
  const up = '../'.repeat(at.split('/').length - 1) || './';
  const apps = allApps(env);
  const own = isAdmin ? (now === 'app' ? 'admin' : now + '-admin') : now;
  if (!isAdmin || now === 'admin-home' || !apps.some(a => a.id === now)) apps.push(...SOLO_GAMES.map(({ admin, ...g }) => (isAdmin ? { ...g, admin } : g))); // 管理者用は、ホームの公開スイッチにだけ出す
  return {
    home: isAdmin ? up + 'admin/' : up, // 「ホームに戻る」の行き先。管理者用は管理者用ホームへ
    ...(isAdmin ? { share: up } : {}), // 友達に渡すURL（アカウント発行の案内文だけに使う）
    apps: apps.map(a => {
      const p = isAdmin ? adminPath(a.id) : a.id + '/';
      if (isAdmin && a.solo) return { ...a, admin: undefined, url: a.admin ? up + a.admin : '', icon: `${up}${a.id}/icons/icon-192.png`, ...(a.id === now ? { now: true } : {}) };
      return { ...a, url: up + p, icon: `${up}${p}icons/icon-192.png`, ...(a.id === now ? { now: true } : {}) };
    }),
    // ログインの控え：ユーザー用（ホームと全部のゲーム）で1つ、管理者用で1つ。2つは別々（ユーザー用でログインしていても、管理者用には入れない）
    // old：アプリごとに別々だった時の場所（1回だけ引きつぐ）
    ses: isAdmin ? `babo:${env}:admins:` : `babo:${env}:`,
    old: ['app', ...GAMES.map(g => g.id)].map(id => (isAdmin ? (id === 'app' ? 'admin' : id + '-admin') : id)).sort((a, b) => (b === own) - (a === own)).map(k => `babo:${env}:${k}:`),
  };
}

/* ---------- どのアプリでも使う書き出し（files を渡すと、service worker がキャッシュする一覧に足す） ---------- */
// 設定（00-config.js）はビルドで作る
// どのアプリでも最初に動くファイルなので、音の決まりもここで伝える：iPhone は、ホーム画面から開いただけで、ほかのアプリの音楽を止めることがある。
// 開いてすぐ 'ambient'（ほかの音とまぜる。マナーモードなら鳴らさない）にしておく
const AMBIENT = `/* ほかのアプリで流している音楽を止めない（iPhone） */\ntry {\n  if (navigator.audioSession) navigator.audioSession.type = 'ambient';\n} catch (e) {}\n`;
const configJs = o => `/* ビルドで作られるファイル（手で直さない） */\n${AMBIENT}const CFG = Object.freeze(${JSON.stringify(o)});\n`;
// スクリプトと見た目のファイルは、中身から作った名前のフォルダ（r + 8文字）に置く。
// 版が変わるとフォルダ名も変わるので、古い service worker のキャッシュから古いファイルが混ざらない
// （混ざると「同じ名前の変数が2つ」などのエラーになる）
// ユーザー用：/*ADMIN*/〜/*/ADMIN*/ を取り除き、管理者用アプリの場所（admin/）が残っていたらビルドを止める（導線を作らない）
const userOnly = t => {
  const u = t.replace(/[ \t]*\/\*ADMIN\*\/[\s\S]*?\/\*\/ADMIN\*\/\n?/g, '');
  const m = /.{0,40}\badmin\/.{0,40}/.exec(u);
  if (m) throw new Error('ユーザー用に管理者用アプリの場所が入っています：' + m[0]);
  return u;
};
function putAssets(dir, assets, files = [], isAdmin = false) {
  if (!isAdmin) assets = assets.map(([p, b]) => [p, userOnly(b)]);
  for (const [p, b] of assets) if (p.endsWith('.js')) new Script(b, { filename: p }); // 文法がまちがっていたら、ここでビルドを止める（実行はしない）
  const h = createHash('sha256');
  for (const [p, b] of assets) h.update(p).update(b);
  const R = 'r' + h.digest('hex').slice(0, 8);
  for (const [p, b] of assets) {
    mkdirSync(dirname(join(dir, R, p)), { recursive: true });
    writeFileSync(join(dir, R, p), b);
    files.push(`${R}/${p}`);
  }
  return R;
}
// 画面のファイル。開発用は、どのアプリも <html data-env="dev"> と「開発用」の印（src/css/dev.css）を付けて、本番とひと目で見分けられるようにする
// どのアプリも、ダブルタップで拡大しないようにする（2本指の拡大は残す）。先頭に弱い決まりで入れるので、画面ごとの touch-action（ドラッグなど）はそのまま効く
const NO_DTZOOM = '<style>:where(*){touch-action:manipulation}</style>';
function putHtml(dir, env, html) {
  html = html.replace(/<head>/, m => m + NO_DTZOOM);
  if (!html.includes(NO_DTZOOM)) throw new Error('ダブルタップの決まりが入りませんでした');
  if (env !== 'prod') {
    if (!/<html[^>]* data-env="dev"/.test(html)) html = html.replace('<html', '<html data-env="dev"');
    html = html.replace('</head>', () => `<style>\n${readFileSync(join(SRC, 'css/dev.css'), 'utf8')}</style>\n</head>`);
    if (!html.includes('.dev-mark')) throw new Error('開発用の印が入りませんでした');
  }
  writeFileSync(join(dir, 'index.html'), html);
}
function putIcons(dir, env, from, files = []) {
  mkdirSync(join(dir, 'icons'), { recursive: true });
  for (const sz of [180, 192, 512]) {
    cpSync(join(from, `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
    files.push(`icons/icon-${sz}.png`);
  }
}
// scope：ユーザー用はどのアプリも環境の全体（../）。ホーム画面から開いたまま、ほかのゲームやホームへ移れる
function putManifest(dir, { title, short, bg, theme, portrait, scope = './' }, files = []) {
  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope,
    display: 'standalone',
    ...(portrait ? { orientation: 'portrait' } : {}),
    background_color: bg,
    theme_color: theme,
    lang: 'ja',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
  files.push('manifest.webmanifest');
}
// service worker：中身が変わるとキャッシュ名（版）も変わる。版を返す
function putSw(dir, ns, files) {
  const h = createHash('sha256');
  for (const f of files.filter(f => f !== './')) h.update(f).update(readFileSync(join(dir, f)));
  const ver = h.digest('hex').slice(0, 12);
  const sw = readFileSync(join(SRC, 'sw.js'), 'utf8').replace('%VERSION%', `${ns}${ver}`).replace('%FILES%', JSON.stringify(files));
  writeFileSync(join(dir, 'sw.js'), sw);
  return ver;
}

function build(env, app) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const isAdmin = app === 'admin';
  const at = isAdmin ? adminPath('app') : 'app/';
  const dir = join(OUT, env === 'prod' ? '' : 'dev', at);
  const ns = `babo:${env}:${app}:`;
  const files = [];
  /* 本番の管理者用：マスタを公開したら開発用にも同じものを置く（開発用の管理者用と同じログインを使う） */
  let mirror = null;
  if (env === 'prod' && isAdmin && ENVS.dev) {
    noSecrets('dev', ENVS.dev);
    mirror = { url: ENVS.dev.url, key: ENVS.dev.key, ns: 'babo:dev:admin:', ses: 'babo:dev:admins:', old: ['babo:dev:admin:'] };
  }

  const cfg = configJs({ env, app, url: conf.url, key: conf.key, ns, title: 'バボカ!!BREAK', sub: isAdmin ? '管理者用' : '対戦シミュレーター', maker: MAKER, ...site(env, at, 'app', isAdmin), ...(mirror ? { mirror } : {}) });
  const list = [...JS.head, ...(isAdmin ? JS.adminA : []), ...JS.mid, ...(isAdmin ? JS.adminB : JS.user), ...JS.tail];
  const assets = [];
  for (const f of list) assets.push(['js/' + f.split('/').pop(), f === 'boot/00-config.js' ? cfg : readFileSync(join(SRC, 'js', f), 'utf8')]);
  for (const c of [...CSS, 'fx', 'fx-ball', 'fx-card']) assets.push([`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8')]);
  const R = putAssets(dir, assets, files, isAdmin);
  putIcons(dir, env, join(SRC, 'icons'), files);

  // index.html：管理者だけの部分（<!--ADMIN-->〜<!--/ADMIN-->）はユーザー用から取り除く
  let html = readFileSync(join(SRC, 'index.html'), 'utf8');
  // 管理者用アプリは「管理者用」タブだけ（対戦などのタブ <!--USER-->〜<!--/USER--> は取り除き、最初から管理者用の画面を出す）
  html = isAdmin
    ? html
        .replace(/<!--USER-->[\s\S]*?<!--\/USER-->/g, '')
        .replace(/<!--\/?ADMIN-->/g, '')
        .replace('<section class="view on" id="v-play">', '<section class="view" id="v-play">')
        .replace('<section class="view" id="v-cards">', '<section class="view on" id="v-cards">')
        .replace('name="mode" value="hot"', 'name="mode" value="hot" checked')
    : html.replace(/<!--ADMIN-->[\s\S]*?<!--\/ADMIN-->/g, '').replace(/<!--\/?USER-->/g, '');
  html = html.replace('<link rel="stylesheet" href="css/utils.css" />', '<link rel="stylesheet" href="css/utils.css" />\n    <link rel="stylesheet" href="css/auth.css" />');
  const title = `バボカ!!BREAK ${isAdmin ? '管理者用' : '対戦シミュレーター'}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? 'バボカ管理' : 'バボカ'}${env === 'prod' ? '' : 'dev'}`;
  /* 管理者用は青と白、ユーザー用は赤と黒 */
  const themeColor = env === 'prod' ? (isAdmin ? '#1f5fd6' : '#1b1b1f') : isAdmin ? '#f5c400' : '#1b1b1f';
  html = html.replace('<html lang="ja">', `<html lang="ja"${isAdmin ? ' data-app="admin"' : ''}${env === 'prod' ? '' : ' data-env="dev"'}>`);
  if (isAdmin)
    html = html
      .replace('<span class="l2">対戦シミュレーター</span>', '<span class="l2">管理者用</span>');
  html = html
    .replace('<meta name="theme-color" content="#1b1b1f" />', `<meta name="theme-color" content="${themeColor}" />`)
    .replace('href="manifest.webmanifest"', isAdmin ? 'href="../manifest.webmanifest"' : 'href="manifest.webmanifest"')
    .replace('%CSP%', csp(conf, mirror))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%APPVER%', APP_VERSION)
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/js/${f.split('/').pop()}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z]+%/.test(html)) throw new Error('index.html に置きかえ忘れがあります');
  putHtml(dir, env, html);
  files.push('./', 'index.html');

  // 管理者用はいつもネットから読む（service worker とホーム画面用の設定は、管理者用ホームのものだけ）
  if (!isAdmin) {
    putManifest(dir, { title, short, bg: '#0e0e10', theme: themeColor, scope: '../' }, files);
    putSw(dir, ns, files);
  }
  console.log(`${env}/${at}: ${files.length} files, ${R}`);
}

// ドロボーにゃんこ（src/nyanko/）。ゲーム本体は1つ、ログインとセーブは cloud.js
// 管理者の機能は別のアプリ（nyanko-admin）に分ける。ゲームのほうには入れない（アカウントは管理者用ホームで発行する）
const NYANKO_VERSION = '1.6.1';
function buildNyanko(env) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'nyanko');
  const dir = join(OUT, env === 'prod' ? '' : 'dev', 'nyanko');
  const ns = `babo:${env}:nyanko:`;
  const files = [];
  const S = site(env, 'nyanko/', 'nyanko', false);
  const cfg = configJs({ env, app: 'nyanko', url: conf.url, key: conf.key, ns, ...S, old: [ns, ...S.old] }); // ログインは全部のゲームと共通（前の、別々だった時の控えも1回だけ引きつぐ）
  const assets = [
    ['js/00-config.js', cfg],
    ['js/00-sb.js', readFileSync(join(SRC, 'js/boot/00-sb.js'), 'utf8')],
    ['js/cloud.js', readFileSync(join(N, 'cloud.js'), 'utf8')],
    ['js/game.js', readFileSync(join(N, 'game.js'), 'utf8')],
  ];
  const R = putAssets(dir, assets, files);
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `ドロボーにゃんこ${env === 'prod' ? '' : '（開発）'}`;
  const short = `にゃんこ${env === 'prod' ? '' : 'dev'}`;
  let html = readFileSync(join(N, 'index.html'), 'utf8')
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%AUTHCSS%', readFileSync(join(N, 'auth.css'), 'utf8'))
    .replace(
      '%SCRIPTS%',
      [
        ...(env === 'prod' ? [] : ['<div class="envbadge">開発用 v' + NYANKO_VERSION + '</div>']),
        `<script src="${R}/js/00-config.js"></script>`,
        `<script src="${R}/js/00-sb.js"></script>`,
        `<script src="${R}/js/cloud.js" data-game="${R}/js/game.js"></script>`,
      ].join('\n'),
    );
  if (/%[A-Z]+%/.test(html)) throw new Error('nyanko/index.html に置きかえ忘れがあります');
  putHtml(dir, env, html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: '#0e1a21', theme: '#0e1a21', portrait: true, scope: '../' }, files);
  const ver = putSw(dir, ns, files);
  console.log(`${env}/nyanko: ${files.length} files, v${ver}`);
}

// ドロボーにゃんこ 管理者用（src/nyanko-admin/）。いつもネットから読む（service worker は置かない）
// 本番は青と白、開発は黄色。role = admin の人だけが使える（サーバーの関数も private.is_admin() で確かめる）
function buildNyankoAdmin(env) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'nyanko-admin');
  const dir = join(OUT, env === 'prod' ? '' : 'dev', 'nyanko-admin');
  const ns = `babo:${env}:nyanko-admin:`;
  const S = site(env, 'nyanko-admin/', 'nyanko', true);
  const cfg = configJs({ env, app: 'nyanko-admin', url: conf.url, key: conf.key, ns, ...S, old: [ns, ...S.old] });
  const assets = [
    ['js/00-config.js', cfg],
    ['js/00-sb.js', readFileSync(join(SRC, 'js/boot/00-sb.js'), 'utf8')],
    ['js/admin.js', readFileSync(join(N, 'admin.js'), 'utf8')],
  ];
  const R = putAssets(dir, assets, [], true);
  putIcons(dir, env, join(SRC, 'nyanko', 'icons'));
  const title = `にゃんこ管理者用${env === 'prod' ? '' : '（開発）'}`;
  const short = `にゃんこ管理${env === 'prod' ? '' : 'dev'}`;
  const theme = env === 'prod' ? '#1f5fd6' : '#f5c400';
  const html = readFileSync(join(N, 'index.html'), 'utf8')
    .replace('%HTMLATTR%', ` data-app="admin"${env === 'prod' ? '' : ' data-env="dev"'}`)
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%THEME%', theme)
    .replace('%SCRIPTS%', ['00-config.js', '00-sb.js', 'admin.js'].map(f => `<script src="${R}/js/${f}"></script>`).join('\n'));
  if (/%[A-Z]+%/.test(html)) throw new Error('nyanko-admin/index.html に置きかえ忘れがあります');
  putHtml(dir, env, html);
  putManifest(dir, { title, short, bg: env === 'prod' ? '#f4f7fd' : '#fffdf3', theme: theme });
  console.log(`${env}/nyanko-admin: ${R}`);
}

// ログインは共用の画面（00-auth.js）、中身は自分のファイルだけのゲーム（src/<id>/）
//   js … 読み込む順（/ があるものは src/js/ の共用、ないものは src/<id>/ の中）／ css … 共用の見た目（そのあとに <id>.css）／ img … カードの絵（src/<id>/img/）
const PLAIN_GAMES = [
  { id: 'rokkoku', ver: '1.9.0', lead: '2人用カードゲーム', short: '六刻', bg: '#0c0911', img: true, css: ['auth'], js: ['boot/00-config.js', 'boot/00-sb.js', 'shared/01-core.js', 'fx.js', 'game.js', 'boot/00-auth.js', 'shared/16s-sololog.js', 'app.js'] },
  { id: 'debate', ver: '0.1.0', lead: 'みんなで話すゲーム', short: 'こじつけ総選挙', bg: '#bfe0ea', css: ['auth'], js: ['boot/00-config.js', 'boot/00-sb.js', 'shared/01-core.js', 'data.js', 'game.js', 'boot/00-auth.js', 'app.js'] },
];
function buildPlain(g, env) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, g.id);
  const at = `${g.id}/`;
  const dir = join(OUT, env === 'prod' ? '' : 'dev', at);
  const ns = `babo:${env}:${g.id}:`;
  const files = [];
  const { name } = SOLO_GAMES.find(a => a.id === g.id);
  const cfg = configJs({ env, app: 'app', url: conf.url, key: conf.key, ns, title: g.lead, sub: name, maker: '', ver: g.ver, ...site(env, at, g.id, false) });
  const js = f => 'js/' + f.split('/').pop();
  const R = putAssets(dir, [
    ...g.js.map(f => [js(f), f === 'boot/00-config.js' ? cfg : readFileSync(f.includes('/') ? join(SRC, 'js', f) : join(N, f), 'utf8')]),
    ...g.css.map(c => [`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8')]),
    [`css/${g.id}.css`, readFileSync(join(N, g.id + '.css'), 'utf8')],
  ], files);
  if (g.img) {
    cpSync(join(N, 'img'), join(dir, 'img'), { recursive: true });
    files.push(...readdirSync(join(N, 'img')).sort().map(f => `img/${f}`));
  }
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `${name}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${g.short}${env === 'prod' ? '' : 'dev'}`;
  const html = readFileSync(join(N, 'index.html'), 'utf8')
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%SCRIPTS%', g.js.map(f => `<script src="${R}/${js(f)}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z]+%/.test(html)) throw new Error(g.id + '/index.html に置きかえ忘れがあります');
  putHtml(dir, env, html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: g.bg, theme: g.bg, portrait: true, scope: '../' }, files);
  putSw(dir, ns, files);
  console.log(`${env}/${at}: ${files.length} files, ${R}`);
}
// CPUの先読み用に、対戦エンジンの「待たない写し」を作る（GameBaseS・GameS）。画面の演出を待つための async・await を取り除いただけで、中身は同じ。元のエンジンを直せば、写しも自動で新しくなる
export function twinJs(base, eng) {
  const cls = (s, n) => {
    const i = s.indexOf(`class ${n} `), j = s.indexOf('\n}\n', i);
    if (i < 0 || j < 0) throw new Error(`エンジンの写しを作れません：${n}`);
    return s.slice(i, j + 3).replace(/\basync\s+/g, '').replace(/\bawait\s+/g, '');
  };
  return '/* twin.js：対戦エンジンの待たない写し（build.mjs の twinJs が作る。CPUの先読み用） */\n' + cls(base, 'GameBase').replace('class GameBase ', 'class GameBaseS ') + cls(eng, 'Game').replace('class Game extends GameBase', 'class GameS extends GameBaseS') + 'Game.prototype.syncTwin = GameS.prototype;\n';
}
// カードゲーム（ホロビート など）。それぞれユーザー用と管理者用を作る
// カードの一覧と画像はリポジトリに入れない（Supabase の ○○_master と master/○○/img/ から読む）
// 見た目（src/css/）と、ゲームの中身によらない部分は共用のファイルを使う。このフォルダ（src/<dir>/）が無いブランチでは作らない
// 読み込む順。'=' … src/js/ の中（バボカと共用の shared・admin・boot と、カードゲーム共通の card）／なし … src/<ゲーム>/js/ の中
// card/c- … カードゲーム全部の共通、card/d- … デッキを組むゲームの共通
const DECK_GAME_JS = {
  head: ['=boot/00-config', '=boot/00-sb', '=shared/01-core', '=shared/01b-rand', 'data', '=card/d-engine', 'engine', 'cpu', '=shared/02b-master-common', '=card/c-base', '=shared/16q-sync', 'base', '=card/d-base', '=shared/16r-merge', '=shared/03-ui-common', '=shared/03c-nav', '=shared/03b-dialog', 'filter', '=card/d-filter'],
  user: ['=user/90-stubs', '=shared/16u-push', '=shared/16n-friend', '=shared/16p-own'],
  mid: ['=shared/05a-sortable', '=shared/05b-deck-common', '=shared/05c-deck-image', '=shared/05d-deck-many', 'deck', '=card/d-deck', '=card/d-cardlist', '=shared/19b-cardlist-common', '=shared/06-records', '=shared/16a-backup', '=shared/16o-avatar', '=shared/16d-dist', '=shared/16e-changelog'],
  userB: ['=shared/16f-playlog', '=shared/16i-clock', '=shared/16l-nofx', '=shared/16m-snd', 'snd', '=shared/16k-fx', 'fx', 'board', 'cutin', '=shared/07b-setup-common', '=shared/16w-match-ui', '=card/c-play', 'play', '=card/d-play', '=shared/16g-playhist', '=shared/16t-cpulv', '=shared/16j-gaunt', '=shared/16b-deck-lock', '=card/d-online', 'online', '=shared/16v-online-core', '=card/c-online', '=shared/16h-room', '=card/d-learn', '=shared/18b-learn-send'],
  adminB: ['=admin/04a-admin-common', '=card/c-admin', '=card/d-publish', 'import', '=card/d-import', 'admin', '=card/d-admin', '=admin/22-dist', '=admin/23-changelog', '=admin/24-playlog', '=admin/25-back'],
  tail: ['=boot/00-auth', 'ui', '=card/d-ui', '=card/c-main'],
};
// ルールの説明（設定の中）：GUIDE_JS を user に足す
const GUIDE_JS = ['guide', '=shared/03e-guide'];
// デッキを組むゲームのチュートリアル（設定の中）：台本 tutor.js と、動かすしくみ d-tutor を d-play の後ろに足す
const LOOK_JS = '=card/c-look'; // CPUの先読み（ほろ・にじ・おと）
const withCards = js => ({ ...js, userB: [LOOK_JS, ...js.userB] }); // 先読みはするが、覚えた値（net）はまだないゲーム（ナルトカード）
const withLook = js => ({ ...js, userB: ['net', LOOK_JS, ...js.userB] }); // net … 自己対戦で覚えた値
const withTree = js => ({ ...js, userB: ['twin', 'net', LOOK_JS, '=card/c-tree', ...js.userB] }); // ターンの手順をまるごと試す先読み（twin … 待たないエンジン）
const withTutor = js => ({ ...js, user: [...js.user, ...GUIDE_JS], userB: js.userB.flatMap(f => (f === '=card/d-play' ? [f, 'tutor', '=shared/03f-coach', '=card/d-tutor'] : [f])) });
const AUTO_JS = {
  head: ['=boot/00-config', '=boot/00-sb', '=shared/01-core', '=shared/01b-rand', 'data', 'engine', 'cpu', '=shared/02b-master-common', '=card/c-base', '=shared/16q-sync', 'base', '=shared/03-ui-common', '=shared/03c-nav', '=shared/03b-dialog'],
  user: ['=user/90-stubs', '=shared/16u-push', '=shared/16n-friend', '=shared/16p-own', ...GUIDE_JS],
  mid: ['cardlist', '=shared/06-records', '=shared/16a-backup', '=shared/16o-avatar', '=shared/16e-changelog'],
  userB: [LOOK_JS, '=shared/16f-playlog', '=shared/16i-clock', '=shared/16l-nofx', '=shared/16m-snd', 'snd', '=shared/07b-setup-common', '=shared/16w-match-ui', '=card/c-play', 'play', '=shared/03f-coach', 'tutor', '=shared/16g-playhist', '=shared/16t-cpulv', '=shared/16j-gaunt', 'online', '=shared/16v-online-core', '=card/c-online', '=shared/16h-room'],
  adminB: ['=admin/23-changelog', '=admin/24-playlog', '=admin/04a-admin-common', '=card/c-admin', 'admin', '=admin/25-back'],
  tail: ['=boot/00-auth', 'ui', '=card/c-main'],
};
// id … 表・関数・CFG.game の名前と、アプリの場所 / prod … 本番にも出すか / font … 書体を Zen Kaku Gothic New にするか
// page … デッキを組むゲームの画面の土台（src/html/deck-game.html）と見た目（src/css/deck-game.css）を使う。中身は土台の %○○% に入れる言葉
// swap … 共用ファイルの言葉や表の名前の置きかえ（置きかえる文字が見つからなければビルドを止める）
// どのゲームでも同じ、表・関数の名前の置きかえ（'changelog' → 'horo_changelog' など）
const DB_NAMES = { '16d-dist': ['dist_decks'], '16e-changelog': ['changelog'], '16f-playlog': ['play_start', 'play_end'], '22-dist': ['dist_all', 'dist_set', 'dist_del', 'dist_add'], '23-changelog': ['log_add'], '24-playlog': ['play_stats', 'play_recent'] };
const dbSwap = id => Object.fromEntries(Object.entries(DB_NAMES).map(([f, L]) => [f, L.map(n => [`'${n}'`, `'${id}_${n}'`])]));
const GAMES = [
  {
    id: 'horo', dir: 'horo', name: 'ホロビート', maker: MAKER, short: 'ホロビート', ver: '2.37.1', prod: true, font: true, js: withTree(withTutor(DECK_GAME_JS)), page: { FONT: 'Yuji+Boku', EXDECK: '例：赤単七尾', FIRST: '先手', SECOND: '後手' }, theme: '#1a1127', bg: '#251a35',
    swap: {
      ...dbSwap('horo'),
      '01-core': [['（オフライン）', '']],
      '06-records': [['先攻', '先手'], ['後攻', '後手']],
      '16g-playhist': [['先攻', '先手'], ['後攻', '後手']],
    },
  },
  {
    id: 'niji', dir: 'niji', back2: 'カラーカード', name: 'にじなな', maker: MAKER + '・ANYCOLOR株式会社', short: 'にじなな', ver: '0.36.3', prod: true, font: true, js: withTree(withTutor(DECK_GAME_JS)), page: { FONT: 'Mochiy+Pop+One', EXDECK: '例：月ノ美兎', FIRST: '先攻', SECOND: '後攻' }, theme: '#0b132c', bg: '#101a3a',
    swap: {
      ...dbSwap('niji'),
      '01-core': [['（オフライン）', '']],
    },
  },
  {
    // 公式の総合ルールとカードリストはまだ（2027-06-26 発売予定）。体験会の説明をもとにした仮ルールで、先読みは c-look だけ（学習した値はまだない）
    id: 'naruto', dir: 'naruto', name: 'ナルトカード', maker: '株式会社バンダイ・集英社', short: 'ナルト', ver: '0.2.0', prod: true, font: true, js: withCards(withTutor(DECK_GAME_JS)), page: { FONT: 'Reggae+One', EXDECK: '例：赤ナルト', FIRST: '先攻', SECOND: '後攻' }, theme: '#15161b', bg: '#191a1f',
    swap: {
      ...dbSwap('naruto'),
      '01-core': [['（オフライン）', '']],
    },
  },
  {
    id: 'autorica', dir: 'auto', nobk: true, name: 'オートリカ', maker: 'amii games. ', short: 'オートリカ', ver: '0.22.1', prod: true, font: false, js: AUTO_JS, theme: '#3f4751', bg: '#24282e',
    swap: {
      '06-records': [['デッキ', '機士']],
      '16g-playhist': [['デッキ', '機士']],
      '16e-changelog': [["'changelog'", "'autorica_changelog'"]],
      // このゲームには引き分け（winner = 2）がある
      '16f-playlog': [["'play_start'", "'autorica_play_start'"], ["'play_end'", "'autorica_play_end'"], ['if (!G.over) return null;', "if (!G.over) return null;\n  if (G.over.winner === 2) return 'draw';"]],
      '23-changelog': [["'log_add'", "'autorica_log_add'"]],
      '24-playlog': [["'play_stats'", "'autorica_play_stats'"], ["'play_recent'", "'autorica_play_recent'"]],
    },
  },
];
const movedHTML = to => `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><title>移動しました</title><a href="${to}">新しい場所を開く</a></html>`;
function buildGame(g, env, isAdmin) {
  const app = g.id + (isAdmin ? '-admin' : ''); /* 端末の控え（下書きなど）の名前。場所が変わっても前のまま */
  const at = isAdmin ? adminPath(g.id) : g.id + '/';
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, g.dir);
  const dir = join(OUT, env === 'prod' ? '' : 'dev', at);
  const ns = `babo:${env}:${app}:`;
  const files = [];
  // CFG.app は、共用ファイルの見分けに合わせて 'app'（ユーザー用）か 'admin'（管理者用）
  const cfg = configJs({ env, app: isAdmin ? 'admin' : 'app', game: g.id, name: g.name, ...(g.back2 ? { back2: g.back2 } : {}), ...(g.nobk ? { nobk: true } : {}), url: conf.url, key: conf.key, ns, ver: g.ver, title: g.name, sub: isAdmin ? '管理者用' : '対戦シミュレーター', maker: g.maker, ...site(env, at, g.id, isAdmin) });
  // 管理者の機能はユーザー用に入れない。管理者用の対戦は「自分 vs 自分」だけ（テスト用。記録しない）
  const list = [...g.js.head, ...(isAdmin ? [] : g.js.user), ...g.js.mid, ...g.js.userB, ...(isAdmin ? g.js.adminB : []), ...g.js.tail];
  const read = f => {
    if (f === '=boot/00-config') return cfg;
    if (f === 'twin') return twinJs(readFileSync(join(SRC, 'js/card/d-engine.js'), 'utf8'), readFileSync(join(N, 'js/engine.js'), 'utf8'));
    if (f[0] !== '=') return readFileSync(join(N, 'js', f + '.js'), 'utf8');
    let t = readFileSync(join(SRC, 'js', f.slice(1) + '.js'), 'utf8');
    for (const [a, b] of g.swap[f.split('/')[1]] || []) {
      if (!t.includes(a)) throw new Error(`${g.name}：${f} に ${a} が見つかりません`);
      t = t.replaceAll(a, b);
    }
    return t;
  };
  const jsName = f => `js/${f.replace(/^=/, '').split('/').pop()}.js`;
  const font = t => (g.font ? t.replaceAll('M PLUS Rounded 1c', 'Zen Kaku Gothic New').replaceAll('Noto Sans JP', 'Zen Kaku Gothic New') : t);
  const assets = [
    ...list.map(f => [jsName(f), read(f)]),
    // 色は <dir>.css で上書き、書体はここで置きかえる
    ...CSS.map(c => [`css/${c}.css`, font(readFileSync(join(SRC, 'css', c + '.css'), 'utf8'))]),
    ['css/card.css', readFileSync(join(SRC, 'css/card.css'), 'utf8')],
    ...(g.page ? [['css/fx.css', font(readFileSync(join(SRC, 'css/fx.css'), 'utf8'))], ['css/deck-game.css', readFileSync(join(SRC, 'css/deck-game.css'), 'utf8')]] : []),
    [`css/${g.dir}.css`, readFileSync(join(N, g.dir + '.css'), 'utf8')],
  ];
  const R = putAssets(dir, assets, files, isAdmin);
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `${g.name} ${isAdmin ? '管理者用' : '対戦シミュレーター'}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? g.short + '管理' : g.short}${env === 'prod' ? '' : 'dev'}`;
  const theme = isAdmin ? (env === 'prod' ? '#1f5fd6' : '#f5c400') : g.theme;
  let html = readFileSync(g.page ? join(SRC, 'html/deck-game.html') : join(N, 'index.html'), 'utf8');
  for (const [k, v] of Object.entries(g.page ? { ...g.page, DIR: g.dir, NAME: g.name, MAKER: g.maker } : {})) html = html.replaceAll(`%${k}%`, v);
  html = isAdmin
    ? html
        .replace(/<!--USER-->[\s\S]*?<!--\/USER-->/g, '')
        .replace(/<!--\/?ADMIN-->/g, '')
        .replace('<section class="view on" id="v-play">', '<section class="view" id="v-play">')
        .replace('<section class="view" id="v-cards">', '<section class="view on" id="v-cards">')
        .replace('name="mode" value="hot"', 'name="mode" value="hot" checked')
    : html.replace(/<!--ADMIN-->[\s\S]*?<!--\/ADMIN-->/g, '').replace(/<!--\/?USER-->/g, '');
  html = html
    .replace('<html lang="ja">', `<html lang="ja"${isAdmin ? ' data-app="admin"' : ''}${env === 'prod' ? '' : ' data-env="dev"'}>`)
    .replace('<meta name="theme-color" content="#1b1b1f" />', `<meta name="theme-color" content="${theme}" />`)
    .replace('href="manifest.webmanifest"', isAdmin ? 'href="../manifest.webmanifest"' : 'href="manifest.webmanifest"')
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%APPVER%', g.ver)
    .replace('%L2%', isAdmin ? '管理者用' : '対戦シミュレーター')
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/${jsName(f)}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z0-9]+%/.test(html)) throw new Error(`${g.dir}/index.html に置きかえ忘れがあります`);
  putHtml(dir, env, html);
  files.push('./', 'index.html');
  if (!isAdmin) putManifest(dir, { title, short, bg: g.bg, theme, scope: '../' }, files);
  else {
    // 前の場所（horo-admin/ など）から、統合した管理者用アプリへ
    const from = join(OUT, env === 'prod' ? '' : 'dev', app);
    mkdirSync(from, { recursive: true });
    writeFileSync(join(from, 'index.html'), movedHTML(`../${at}`));
  }
  // 管理者用はいつもネットから読む（service worker は置かない）
  if (!isAdmin) putSw(dir, ns, files);
  console.log(`${env}/${app}: ${files.length} files, ${R}`);
}

// ホーム：ユーザー用（src/home/）は環境のいちばん上（/ と /dev/）、管理者用（src/admin-home/）は admin/ に置く。2つはつながない
const HOME_VERSION = '1.22.2';
function buildHome(env, isAdmin) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, isAdmin ? 'admin-home' : 'home');
  const main = isAdmin ? 'admin-home' : 'home';
  const at = isAdmin ? 'admin/' : '';
  const dir = join(OUT, env === 'prod' ? '' : 'dev', at);
  const ns = `babo:${env}:${main}:`;
  const maker = [...new Set([MAKER, ...GAMES.filter(g => gameOn(g, env)).flatMap(g => g.maker.split('・'))])].join('・');
  const files = [];
  const list = ['boot/00-config.js', 'boot/00-sb.js', 'shared/01-core.js', 'shared/03b-dialog.js', 'shared/16a-backup.js', 'shared/16o-avatar.js', 'boot/00-auth.js', 'ui.js', ...(isAdmin ? [] : ['shared/16u-push.js']), ...(isAdmin ? ['users.js', 'admin/24-playlog.js', 'changelog.js', 'records.js'] : []), main + '.js'];
  const links = site(env, at, main, isAdmin);
  const cfg = configJs({ env, app: isAdmin ? 'admin' : 'home', url: conf.url, key: conf.key, ns, title: isAdmin ? '管理者用' : 'カードゲームのあつまり', sub: 'ちゃむげーむ', maker, ...(isAdmin ? { logAll: true } : {}), ...links });
  const js = f => 'js/' + f.split('/').pop();
  const read = f => (f === 'boot/00-config.js' ? cfg : readFileSync(f === 'ui.js' ? join(SRC, 'home', f) : ['users.js', 'changelog.js', 'records.js', main + '.js'].includes(f) ? join(N, f) : join(SRC, 'js', f), 'utf8'));
  const R = putAssets(dir, [
    ...list.map(f => [js(f), read(f)]),
    ...['base', 'dialog', 'utils', 'auth'].map(c => [`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8')]),
    ...(isAdmin ? ['home', 'admin-home'] : ['home']).map(c => [`css/${c}.css`, readFileSync(join(SRC, c, c + '.css'), 'utf8')]),
  ], files, isAdmin);
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `ちゃむげーむ${isAdmin ? ' 管理者用' : ''}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? 'ちゃむ管理' : 'ちゃむげーむ'}${env === 'prod' ? '' : 'dev'}`;
  const theme = '#ffffff';
  const html = readFileSync(join(N, 'index.html'), 'utf8')
    .replace('%CSP%', csp(conf, null))
    .replace('%DEV%', env === 'prod' ? '' : ' data-env="dev"')
    .replace('%THEME%', theme)
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%MAKER%', maker)
    .replace('%APPVER%', HOME_VERSION)
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/${js(f)}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z0-9]+%/.test(html)) throw new Error(main + '/index.html に置きかえ忘れがあります');
  putHtml(dir, env, html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: isAdmin ? '#ddd2fa' : '#ffdfe3', theme }, files);
  // 管理者用のキャッシュ名は、前に admin/ にあったバボカの管理者用と同じにする（古いキャッシュが片付く）
  putSw(dir, isAdmin ? `babo:${env}:admin:` : ns, files);
  console.log(`${env}/${at || 'ホーム'}: ${files.length} files, ${R}`);
}

rmSync(OUT, { recursive: true, force: true });
const only = process.argv[2]; // node build.mjs dev ／ prod （なしなら両方）
for (const env of only ? [only] : ['prod', 'dev']) {
  // 通知を受け取る service worker（環境ごとに1つ。shared/16u-push.js が登録する）
  cpSync(join(SRC, 'push/sw.js'), join(OUT, env === 'prod' ? '' : 'dev', 'push/sw.js'));
  for (const app of ['app', 'admin']) build(env, app);
  for (const isAdmin of [false, true]) buildHome(env, isAdmin);
  for (const g of GAMES) if (gameOn(g, env)) for (const isAdmin of [false, true]) buildGame(g, env, isAdmin);
  buildNyanko(env);
  buildNyankoAdmin(env);
  for (const g of PLAIN_GAMES) buildPlain(g, env);
}
writeFileSync(join(OUT, '.nojekyll'), '');
writeFileSync(join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

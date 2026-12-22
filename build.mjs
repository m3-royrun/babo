// ばぼるーむ — ビルド（追加のパッケージは使わない。node build.mjs で dist/ に4つのアプリを作る）
//   dist/app/          本番・ユーザー用
//   dist/admin/        本番・管理者用
//   dist/dev/app/      開発・ユーザー用
//   dist/dev/admin/    開発・管理者用
//   dist/nyanko/       本番・ドロボーにゃんこ（ばぼるーむと同じアカウントで遊ぶミニゲーム）
//   dist/dev/nyanko/   開発・ドロボーにゃんこ
//   dist/nyanko-admin/      本番・ドロボーにゃんこ 管理者用（ログ・コイン調整・ガチャ金額）
//   dist/dev/nyanko-admin/  開発・ドロボーにゃんこ 管理者用
//   dist/rokkoku/      本番・六刻の魔宴（2人用カードゲーム。ログインなし・通信なし）
//   dist/dev/rokkoku/  開発・六刻の魔宴
//   dist/dev/horo/        開発・ほろるーむ（ホロビートカードゲームの対戦シミュレーター。開発用だけ）
//   dist/dev/horo-admin/  開発・ほろるーむ 管理者用（カードの取り込み・編集・公開）
//   dist/index.html    入口（ユーザー用へ案内するだけ）
// Supabase の URL と公開キー（publishable）は config/envs.json に書く。service role の鍵は絶対に入れない
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// アプリの版（直したら上げる。画面の左上に「Ver.」で出る）
const APP_VERSION = '1.2.29';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'dist');
const ENVS = JSON.parse(readFileSync(join(ROOT, 'config/envs.json'), 'utf8'));

// 共通と、管理者だけ・ユーザーだけのスクリプト（読み込む順）
const JS = {
  head: ['boot/00-config.js', 'boot/00-sb.js', 'shared/01-core.js', 'shared/02-data.js', 'shared/03-ui-common.js', 'shared/03b-dialog.js'],
  adminA: ['admin/04-admin.js'],
  mid: [
    'shared/05-deck.js',
    'shared/19-cardlist.js',
    'shared/06-records.js',
    'shared/07-setup.js',
    'shared/08-engine.js',
    'shared/09-skill-base.js',
    'shared/10-skill-run.js',
    'shared/11-skill-effects.js',
    'shared/12-skill-trigger.js',
    'shared/13-cpu.js',
    'shared/14-render.js',
    'shared/15-input.js',
    'shared/16a-backup.js',
    'shared/16c-online.js',
    'shared/16d-dist.js',
    'shared/16e-changelog.js',
    'shared/16f-playlog.js',
    'shared/18-learn-rec.js',
  ],
  adminB: ['shared/16b-localdata.js', 'admin/16-selftest.js', 'admin/18-learn.js', 'admin/20-publish.js', 'admin/21-users.js', 'admin/22-dist.js', 'admin/23-changelog.js', 'admin/24-playlog.js'],
  user: ['user/90-stubs.js'],
  tail: ['boot/00-auth.js', 'shared/17-main.js'],
};
const CSS = ['base', 'admin', 'deck', 'records', 'game', 'dialog', 'utils', 'auth'];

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

function build(env, app) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const dir = join(OUT, env === 'prod' ? '' : 'dev', app);
  mkdirSync(join(dir, 'icons'), { recursive: true });
  const isAdmin = app === 'admin';
  const ns = `babo:${env}:${app}:`;
  const files = [];
  /* 本番の管理者用：マスタを公開したら開発用にも同じものを置く（開発用の管理者用と同じログインを使う） */
  let mirror = null;
  if (env === 'prod' && isAdmin && ENVS.dev) {
    noSecrets('dev', ENVS.dev);
    mirror = { url: ENVS.dev.url, key: ENVS.dev.key, ns: 'babo:dev:admin:' };
  }

  // 設定（00-config.js）はビルドで作る
  const cfg = `/* ビルドで作られるファイル（手で直さない） */\nconst CFG = Object.freeze(${JSON.stringify({ env, app, url: conf.url, key: conf.key, ns, ...(mirror ? { mirror } : {}) })});\n`;
  const list = [...JS.head, ...(isAdmin ? JS.adminA : []), ...JS.mid, ...(isAdmin ? JS.adminB : JS.user), ...JS.tail];
  // スクリプトと見た目のファイルは、中身から作った名前のフォルダ（r + 8文字）に置く。
  // 版が変わるとフォルダ名も変わるので、古い service worker のキャッシュから古いファイルが混ざらない
  // （混ざると「同じ名前の変数が2つ」などのエラーになる）
  const assets = [];
  for (const f of list) assets.push(['js/' + f.split('/').pop(), f === 'boot/00-config.js' ? cfg : readFileSync(join(SRC, 'js', f), 'utf8')]);
  for (const c of CSS) assets.push([`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8')]);
  const ah = createHash('sha256');
  for (const [p, b] of assets) ah.update(p).update(b);
  const R = 'r' + ah.digest('hex').slice(0, 8);
  mkdirSync(join(dir, R, 'js'), { recursive: true });
  mkdirSync(join(dir, R, 'css'), { recursive: true });
  for (const [p, b] of assets) {
    writeFileSync(join(dir, R, p), b);
    files.push(`${R}/${p}`);
  }
  for (const sz of [180, 192, 512]) {
    cpSync(join(SRC, 'icons', `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
    files.push(`icons/icon-${sz}.png`);
  }

  // index.html：管理者だけの部分（<!--ADMIN-->〜<!--/ADMIN-->）はユーザー用から取り除く
  let html = readFileSync(join(SRC, 'index.html'), 'utf8');
  // 管理者用アプリは「管理者用」タブだけ（対戦などのタブ <!--USER-->〜<!--/USER--> は取り除き、最初から管理者用の画面を出す）
  html = isAdmin
    ? html
        .replace(/<!--USER-->[\s\S]*?<!--\/USER-->/g, '')
        .replace(/<!--\/?ADMIN-->/g, '')
        .replace('<button data-view="cards">', '<button data-view="cards" class="on">')
        .replace('<section class="view on" id="v-play">', '<section class="view" id="v-play">')
        .replace('<section class="view" id="v-cards">', '<section class="view on" id="v-cards">')
    : html.replace(/<!--ADMIN-->[\s\S]*?<!--\/ADMIN-->/g, '').replace(/<!--\/?USER-->/g, '');
  html = html.replace('<link rel="stylesheet" href="css/utils.css" />', '<link rel="stylesheet" href="css/utils.css" />\n    <link rel="stylesheet" href="css/auth.css" />');
  const title = `バボカ!!BREAK ${isAdmin ? '管理者用' : '対戦シミュレーター'}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? 'バボ管理' : 'バボ'}${env === 'prod' ? '' : 'dev'}`;
  /* 管理者用は青と白、ユーザー用は赤と黒 */
  const themeColor = env === 'prod' ? (isAdmin ? '#1f5fd6' : '#1b1b1f') : isAdmin ? '#f5c400' : '#1b1b1f';
  html = html.replace('<html lang="ja">', `<html lang="ja"${isAdmin ? ' data-app="admin"' : ''}${env === 'prod' ? '' : ' data-env="dev"'}>`);
  if (isAdmin)
    html = html
      .replace('<span class="l2">対戦シミュレーター</span>', '<span class="l2">管理者用</span>');
  html = html
    .replace('<meta name="theme-color" content="#1b1b1f" />', `<meta name="theme-color" content="${themeColor}" />`)
    .replace('%CSP%', csp(conf, mirror))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%APPVER%', APP_VERSION)
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/js/${f.split('/').pop()}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z]+%/.test(html)) throw new Error('index.html に置きかえ忘れがあります');
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');

  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: isAdmin ? (env === 'prod' ? '#f4f7fd' : '#fffdf3') : '#0e0e10',
    theme_color: themeColor,
    lang: 'ja',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
  files.push('manifest.webmanifest');

  // service worker：中身が変わるとキャッシュ名（版）も変わる
  const h = createHash('sha256');
  for (const f of files.filter(f => f !== './')) h.update(f).update(readFileSync(join(dir, f)));
  const ver = h.digest('hex').slice(0, 12);
  const sw = readFileSync(join(SRC, 'sw.js'), 'utf8')
    .replace('%VERSION%', `${ns}${ver}`)
    .replace('%FILES%', JSON.stringify(files));
  writeFileSync(join(dir, 'sw.js'), sw);
  console.log(`${env}/${app}: ${files.length} files, v${ver}`);
}

// ドロボーにゃんこ（src/nyanko/）。ゲーム本体は1つ、ログインとセーブは cloud.js
// 管理者の機能は別のアプリ（nyanko-admin）に分ける。ゲームのほうには入れない（アカウントはばぼるーむの管理者用アプリで発行する）
const NYANKO_VERSION = '1.3.0';
function buildNyanko(env) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'nyanko');
  const dir = join(OUT, env === 'prod' ? '' : 'dev', 'nyanko');
  mkdirSync(join(dir, 'icons'), { recursive: true });
  const ns = `babo:${env}:nyanko:`;
  const files = [];
  const cfg = `/* ビルドで作られるファイル（手で直さない） */\nconst CFG = Object.freeze(${JSON.stringify({ env, app: 'nyanko', url: conf.url, key: conf.key, ns })});\n`;
  const assets = [
    ['js/00-config.js', cfg],
    ['js/00-sb.js', readFileSync(join(SRC, 'js/boot/00-sb.js'), 'utf8')],
    ['js/cloud.js', readFileSync(join(N, 'cloud.js'), 'utf8')],
    ['js/game.js', readFileSync(join(N, 'game.js'), 'utf8')],
  ];
  const ah = createHash('sha256');
  for (const [p, b] of assets) ah.update(p).update(b);
  const R = 'r' + ah.digest('hex').slice(0, 8);
  mkdirSync(join(dir, R, 'js'), { recursive: true });
  for (const [p, b] of assets) {
    writeFileSync(join(dir, R, p), b);
    files.push(`${R}/${p}`);
  }
  for (const sz of [180, 192, 512]) {
    cpSync(join(N, 'icons', `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
    files.push(`icons/icon-${sz}.png`);
  }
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
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0e1a21',
    theme_color: '#0e1a21',
    lang: 'ja',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
  files.push('manifest.webmanifest');
  const h = createHash('sha256');
  for (const f of files.filter(f => f !== './')) h.update(f).update(readFileSync(join(dir, f)));
  const ver = h.digest('hex').slice(0, 12);
  writeFileSync(join(dir, 'sw.js'), readFileSync(join(SRC, 'sw.js'), 'utf8').replace('%VERSION%', `${ns}${ver}`).replace('%FILES%', JSON.stringify(files)));
  console.log(`${env}/nyanko: ${files.length} files, v${ver}`);
}

// ドロボーにゃんこ 管理者用（src/nyanko-admin/）。いつもネットから読む（service worker は置かない）
// 本番は青と白、開発は黄色。role = admin の人だけが使える（サーバーの関数も private.is_admin() で確かめる）
function buildNyankoAdmin(env) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'nyanko-admin');
  const dir = join(OUT, env === 'prod' ? '' : 'dev', 'nyanko-admin');
  mkdirSync(join(dir, 'icons'), { recursive: true });
  const ns = `babo:${env}:nyanko-admin:`;
  const cfg = `/* ビルドで作られるファイル（手で直さない） */\nconst CFG = Object.freeze(${JSON.stringify({ env, app: 'nyanko-admin', url: conf.url, key: conf.key, ns })});\n`;
  const assets = [
    ['js/00-config.js', cfg],
    ['js/00-sb.js', readFileSync(join(SRC, 'js/boot/00-sb.js'), 'utf8')],
    ['js/admin.js', readFileSync(join(N, 'admin.js'), 'utf8')],
  ];
  const ah = createHash('sha256');
  for (const [p, b] of assets) ah.update(p).update(b);
  const R = 'r' + ah.digest('hex').slice(0, 8);
  mkdirSync(join(dir, R, 'js'), { recursive: true });
  for (const [p, b] of assets) writeFileSync(join(dir, R, p), b);
  for (const sz of [180, 192, 512]) cpSync(join(SRC, 'nyanko', 'icons', `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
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
  writeFileSync(join(dir, 'index.html'), html);
  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: env === 'prod' ? '#f4f7fd' : '#fffdf3',
    theme_color: theme,
    lang: 'ja',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
  console.log(`${env}/nyanko-admin: ${R}`);
}

// 六刻の魔宴（src/rokkoku/）。ログインなし・Supabase は使わない（どこにも通信しない）。サーバーには何も保存しない
const ROKKOKU_VERSION = '1.3.0';
function buildRokkoku(env) {
  const K = join(SRC, 'rokkoku');
  const dir = join(OUT, env === 'prod' ? '' : 'dev', 'rokkoku');
  mkdirSync(join(dir, 'icons'), { recursive: true });
  mkdirSync(join(dir, 'img'), { recursive: true });
  const ns = `babo:${env}:rokkoku:`;
  const files = [];
  const assets = [['js/game.js', readFileSync(join(K, 'game.js'), 'utf8')]];
  const ah = createHash('sha256');
  for (const [p, b] of assets) ah.update(p).update(b);
  const R = 'r' + ah.digest('hex').slice(0, 8);
  mkdirSync(join(dir, R, 'js'), { recursive: true });
  for (const [p, b] of assets) {
    writeFileSync(join(dir, R, p), b);
    files.push(`${R}/${p}`);
  }
  // カードのイラストと裏面の紋章（ゲームは img/XX.jpg・img/emblem.svg で読む）
  for (const f of readdirSync(join(K, 'img')).filter(f => /^([A-Z]{2}\.jpg|emblem\.svg)$/.test(f)).sort()) {
    cpSync(join(K, 'img', f), join(dir, 'img', f));
    files.push(`img/${f}`);
  }
  for (const sz of [180, 192, 512]) {
    cpSync(join(K, 'icons', `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
    files.push(`icons/icon-${sz}.png`);
  }
  const title = `六刻の魔宴${env === 'prod' ? '' : '（開発）'}`;
  const short = `六刻${env === 'prod' ? '' : 'dev'}`;
  let html = readFileSync(join(K, 'index.html'), 'utf8')
    // 通信先なし：ばぼるーむの CSP から Supabase への接続を外したもの
    .replace('%CSP%', csp(ENVS[env], null).replace(/connect-src [^;]+/, "connect-src 'self'"))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%AUTHCSS%', readFileSync(join(K, 'auth.css'), 'utf8'))
    .replace(
      '%SCRIPTS%',
      [
        ...(env === 'prod' ? [] : ['<div class="envbadge">開発用 v' + ROKKOKU_VERSION + '</div>']),
        `<script src="${R}/js/game.js"></script>`,
      ].join('\n'),
    );
  if (/%[A-Z]+%/.test(html)) throw new Error('rokkoku/index.html に置きかえ忘れがあります');
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0c0911',
    theme_color: '#0c0911',
    lang: 'ja',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
  files.push('manifest.webmanifest');
  const h = createHash('sha256');
  for (const f of files.filter(f => f !== './')) h.update(f).update(readFileSync(join(dir, f)));
  const ver = h.digest('hex').slice(0, 12);
  writeFileSync(join(dir, 'sw.js'), readFileSync(join(SRC, 'sw.js'), 'utf8').replace('%VERSION%', `${ns}${ver}`).replace('%FILES%', JSON.stringify(files)));
  console.log(`${env}/rokkoku: ${files.length} files, v${ver}`);
}

// ほろるーむ（src/horo/）。ユーザー用と管理者用。開発用だけに作る
// カードの一覧と画像はリポジトリに入れない（Supabase の horo_master と master/horo/img/ から読む）
const HORO_VERSION = '1.1.0';
function buildHoro(env, app) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'horo');
  const isAdmin = app === 'horo-admin';
  const dir = join(OUT, env === 'prod' ? '' : 'dev', app);
  mkdirSync(join(dir, 'icons'), { recursive: true });
  const ns = `babo:${env}:${app}:`;
  const files = [];
  const cfg = `/* ビルドで作られるファイル（手で直さない） */\nconst CFG = Object.freeze(${JSON.stringify({ env, app, url: conf.url, key: conf.key, ns, ver: HORO_VERSION })});\n`;
  // 管理者の機能（publish・admin・import）はユーザー用に入れない。対戦画面（match）は管理者用に入れない
  const late = ['data', 'engine', 'cpu', 'app', 'master', ...(isAdmin ? ['publish', 'admin', 'import'] : ['match']), 'boot'];
  const read = f => readFileSync(join(N, 'js', f + '.js'), 'utf8');
  const assets = [
    ['js/00-config.js', cfg],
    ['js/00-sb.js', readFileSync(join(SRC, 'js/boot/00-sb.js'), 'utf8')],
    ['js/cloud.js', read('cloud')],
    ...late.map(f => [`js/${f}.js`, read(f)]),
    ['horo.css', readFileSync(join(N, 'horo.css'), 'utf8')],
  ];
  const ah = createHash('sha256');
  for (const [p, b] of assets) ah.update(p).update(b);
  const R = 'r' + ah.digest('hex').slice(0, 8);
  mkdirSync(join(dir, R, 'js'), { recursive: true });
  for (const [p, b] of assets) {
    writeFileSync(join(dir, R, p), b);
    files.push(`${R}/${p}`);
  }
  for (const sz of [180, 192, 512]) {
    cpSync(join(N, 'icons', `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
    files.push(`icons/icon-${sz}.png`);
  }
  const tag = env === 'prod' ? '' : '（開発）';
  const title = `ほろるーむ${isAdmin ? ' 管理者用' : ''}${tag}`;
  const short = `${isAdmin ? 'ほろ管理' : 'ほろ'}${env === 'prod' ? '' : 'dev'}`;
  const theme = isAdmin ? '#f5c400' : '#1a1127';
  const nav = isAdmin
    ? '<span style="padding-left:8px">ほろるーむ 管理者用（開発用）</span>'
    : [['play', '対戦'], ['cards', 'カード'], ['decks', 'デッキ'], ['records', '対戦記録']].map(([k, t]) => `<button data-v="${k}">${t}</button>`).join('');
  const html = readFileSync(join(N, 'index.html'), 'utf8')
    .replace('%HTMLATTR%', isAdmin ? ' data-app="admin"' : '')
    .replace('%CSP%', csp(conf, null))
    .replace('%THEME%', theme)
    .replace('%SHORT%', short)
    .replace('%TITLE%', title)
    .replace('%CSS%', `${R}/horo.css`)
    .replace('%NAV%', nav)
    .replace(
      '%SCRIPTS%',
      `<script src="${R}/js/00-config.js"></script>\n<script src="${R}/js/00-sb.js"></script>\n<script src="${R}/js/cloud.js" data-files="${late.map(f => `${R}/js/${f}.js`).join(' ')}"></script>`,
    );
  if (/%[A-Z]+%/.test(html)) throw new Error('horo/index.html に置きかえ忘れがあります');
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#251a35',
    theme_color: theme,
    lang: 'ja',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
  writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 1));
  files.push('manifest.webmanifest');
  // 管理者用はいつもネットから読む（service worker は置かない）
  if (!isAdmin) {
    const h = createHash('sha256');
    for (const f of files.filter(f => f !== './')) h.update(f).update(readFileSync(join(dir, f)));
    writeFileSync(join(dir, 'sw.js'), readFileSync(join(SRC, 'sw.js'), 'utf8').replace('%VERSION%', `${ns}${h.digest('hex').slice(0, 12)}`).replace('%FILES%', JSON.stringify(files)));
  }
  console.log(`${env}/${app}: ${files.length} files, ${R}`);
}

rmSync(OUT, { recursive: true, force: true });
const only = process.argv[2]; // node build.mjs dev ／ prod （なしなら両方）
for (const env of only ? [only] : ['prod', 'dev']) {
  for (const app of ['app', 'admin']) build(env, app);
  buildNyanko(env);
  buildNyankoAdmin(env);
  buildRokkoku(env);
  if (env === 'dev') for (const app of ['horo', 'horo-admin']) buildHoro(env, app);
}
writeFileSync(
  join(OUT, 'index.html'),
  `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0; url=app/"><title>バボカ!!BREAK</title><a href="app/">対戦シミュレーターを開く</a></html>`,
);
writeFileSync(join(OUT, '.nojekyll'), '');
writeFileSync(join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

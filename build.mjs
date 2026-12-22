// ばぼるーむ — ビルド（追加のパッケージは使わない。node build.mjs で dist/ に下のアプリを全部作る）
//   dist/app/          本番・ユーザー用
//   dist/admin/        本番・管理者用
//   dist/dev/app/      開発・ユーザー用
//   dist/dev/admin/    開発・管理者用
//   dist/horo/         本番・ほろるーむ（ホロビートカードゲームの対戦シミュレーター）
//   dist/horo-admin/   本番・ほろるーむ 管理者用（カードの取り込み・編集・公開）
//   dist/dev/horo/・dist/dev/horo-admin/  開発・ほろるーむ
//   dist/dev/nyanko/        開発だけ・ドロボーにゃんこ（ばぼるーむと同じアカウントで遊ぶミニゲーム）
//   dist/dev/nyanko-admin/  開発だけ・ドロボーにゃんこ 管理者用（ログ・コイン調整・ガチャ金額）
//   dist/dev/autorica/・dist/dev/autorica-admin/  開発だけ・おとるーむ（オートリカの対戦シミュレーター）
//   dist/dev/niji/・dist/dev/niji-admin/  開発だけ・にじるーむ（にじなな の対戦シミュレーター）
//   dist/index.html    入口（ユーザー用へ案内するだけ）
// Supabase の URL と公開キー（publishable）は config/envs.json に書く。service role の鍵は絶対に入れない
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// アプリの版（直したら上げる。画面の左上に「Ver.」で出る）
const APP_VERSION = '1.2.34';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'dist');
const ENVS = JSON.parse(readFileSync(join(ROOT, 'config/envs.json'), 'utf8'));

// 共通と、管理者だけ・ユーザーだけのスクリプト（読み込む順）
const JS = {
  head: ['boot/00-config.js', 'boot/00-sb.js', 'shared/01-core.js', 'shared/02-data.js', 'shared/03-ui-common.js', 'shared/03b-dialog.js'],
  adminA: ['admin/04-admin.js'],
  mid: [
    'shared/05a-sortable.js',
    'shared/05b-deck-common.js',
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
    'shared/16b-deck-lock.js',
    'shared/16c-online.js',
    'shared/16d-dist.js',
    'shared/16e-changelog.js',
    'shared/16f-playlog.js',
    'shared/16g-playhist.js',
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

/* ---------- どのアプリでも使う書き出し（files を渡すと、service worker がキャッシュする一覧に足す） ---------- */
// 設定（00-config.js）はビルドで作る
const configJs = o => `/* ビルドで作られるファイル（手で直さない） */\nconst CFG = Object.freeze(${JSON.stringify(o)});\n`;
// スクリプトと見た目のファイルは、中身から作った名前のフォルダ（r + 8文字）に置く。
// 版が変わるとフォルダ名も変わるので、古い service worker のキャッシュから古いファイルが混ざらない
// （混ざると「同じ名前の変数が2つ」などのエラーになる）
function putAssets(dir, assets, files = []) {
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
function putIcons(dir, env, from, files = []) {
  mkdirSync(join(dir, 'icons'), { recursive: true });
  for (const sz of [180, 192, 512]) {
    cpSync(join(from, `${env}-${sz}.png`), join(dir, 'icons', `icon-${sz}.png`));
    files.push(`icons/icon-${sz}.png`);
  }
}
function putManifest(dir, { title, short, bg, theme, portrait }, files = []) {
  const manifest = {
    name: title,
    short_name: short,
    start_url: './',
    scope: './',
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
  const dir = join(OUT, env === 'prod' ? '' : 'dev', app);
  const isAdmin = app === 'admin';
  const ns = `babo:${env}:${app}:`;
  const files = [];
  /* 本番の管理者用：マスタを公開したら開発用にも同じものを置く（開発用の管理者用と同じログインを使う） */
  let mirror = null;
  if (env === 'prod' && isAdmin && ENVS.dev) {
    noSecrets('dev', ENVS.dev);
    mirror = { url: ENVS.dev.url, key: ENVS.dev.key, ns: 'babo:dev:admin:' };
  }

  const cfg = configJs({ env, app, url: conf.url, key: conf.key, ns, ...(mirror ? { mirror } : {}) });
  const list = [...JS.head, ...(isAdmin ? JS.adminA : []), ...JS.mid, ...(isAdmin ? JS.adminB : JS.user), ...JS.tail];
  const assets = [];
  for (const f of list) assets.push(['js/' + f.split('/').pop(), f === 'boot/00-config.js' ? cfg : readFileSync(join(SRC, 'js', f), 'utf8')]);
  for (const c of CSS) assets.push([`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8')]);
  const R = putAssets(dir, assets, files);
  putIcons(dir, env, join(SRC, 'icons'), files);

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

  putManifest(dir, { title, short, bg: isAdmin ? (env === 'prod' ? '#f4f7fd' : '#fffdf3') : '#0e0e10', theme: themeColor }, files);

  const ver = putSw(dir, ns, files);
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
  const ns = `babo:${env}:nyanko:`;
  const files = [];
  const cfg = configJs({ env, app: 'nyanko', url: conf.url, key: conf.key, ns });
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
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: '#0e1a21', theme: '#0e1a21', portrait: true }, files);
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
  const cfg = configJs({ env, app: 'nyanko-admin', url: conf.url, key: conf.key, ns });
  const assets = [
    ['js/00-config.js', cfg],
    ['js/00-sb.js', readFileSync(join(SRC, 'js/boot/00-sb.js'), 'utf8')],
    ['js/admin.js', readFileSync(join(N, 'admin.js'), 'utf8')],
  ];
  const R = putAssets(dir, assets);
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
  writeFileSync(join(dir, 'index.html'), html);
  putManifest(dir, { title, short, bg: env === 'prod' ? '#f4f7fd' : '#fffdf3', theme: theme });
  console.log(`${env}/nyanko-admin: ${R}`);
}

// ほろるーむ（src/horo/）。ユーザー用と管理者用
// カードの一覧と画像はリポジトリに入れない（Supabase の horo_master と master/horo/img/ から読む）
// 見た目（src/css/）と、カードゲームの中身によらない部分（対戦記録・配布・更新履歴・ログなど）は、ばぼるーむのファイルをそのまま使う。
// 表・関数の名前や画面の言葉だけ、下の表のとおりに置きかえる（置きかえる文字が見つからなければビルドを止める）
const HORO_VERSION = '2.5.7';
const HORO_JS = {
  head: ['=boot/00-config', '=boot/00-sb', '=shared/01-core', 'data', 'engine', 'cpu', 'base', '=shared/03-ui-common', '=shared/03b-dialog', 'filter'],
  user: ['=user/90-stubs'],
  mid: ['=shared/05a-sortable', '=shared/05b-deck-common', 'deck', 'cardlist', '=shared/06-records', '=shared/16a-backup', '=shared/16d-dist', '=shared/16e-changelog'],
  userB: ['=shared/16f-playlog', 'board', 'cutin', 'play', '=shared/16g-playhist', '=shared/16b-deck-lock', 'online', 'learn'],
  adminB: ['publish', 'import', 'admin', '=admin/21-users', '=admin/22-dist', '=admin/23-changelog', '=admin/24-playlog'],
  tail: ['=boot/00-auth', 'ui', 'main'],
};
const HORO_SWAP = {
  '01-core': [['（オフライン）', '']],
  '00-auth': [['バボカ!!BREAK', 'ほろるーむ']],
  '06-records': [['先攻', '先手'], ['後攻', '後手']],
  '16g-playhist': [['先攻', '先手'], ['後攻', '後手']],
  '16d-dist': [["'dist_decks'", "'horo_dist_decks'"]],
  '16e-changelog': [["'changelog'", "'horo_changelog'"]],
  '16f-playlog': [["'play_start'", "'horo_play_start'"], ["'play_end'", "'horo_play_end'"]],
  '21-users': [["'backup_times'", "'horo_save_times'"]],
  '22-dist': [["'dist_all'", "'horo_dist_all'"], ["'dist_set'", "'horo_dist_set'"], ["'dist_del'", "'horo_dist_del'"], ["'dist_add'", "'horo_dist_add'"]],
  '23-changelog': [["'log_all'", "'horo_log_all'"], ["'log_add'", "'horo_log_add'"], ["'log_set'", "'horo_log_set'"], ["'log_del'", "'horo_log_del'"]],
  '24-playlog': [["'play_stats'", "'horo_play_stats'"], ["'play_recent'", "'horo_play_recent'"]],
};
function buildHoro(env, app) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'horo');
  const isAdmin = app === 'horo-admin';
  const dir = join(OUT, env === 'prod' ? '' : 'dev', app);
  const ns = `babo:${env}:${app}:`;
  const files = [];
  // CFG.app は、共用ファイルの見分けに合わせて 'app'（ユーザー用）か 'admin'（管理者用）
  const cfg = configJs({ env, app: isAdmin ? 'admin' : 'app', game: 'horo', url: conf.url, key: conf.key, ns, ver: HORO_VERSION });
  // 管理者の機能はユーザー用に入れない。対戦画面は管理者用に入れない
  const list = [...HORO_JS.head, ...(isAdmin ? [] : HORO_JS.user), ...HORO_JS.mid, ...(isAdmin ? HORO_JS.adminB : HORO_JS.userB), ...HORO_JS.tail];
  const read = f => {
    if (f === '=boot/00-config') return cfg;
    if (f[0] !== '=') return readFileSync(join(N, 'js', f + '.js'), 'utf8');
    let t = readFileSync(join(SRC, 'js', f.slice(1) + '.js'), 'utf8');
    for (const [a, b] of HORO_SWAP[f.split('/')[1]] || []) {
      if (!t.includes(a)) throw new Error(`ほろるーむ：${f} に ${a} が見つかりません`);
      t = t.replaceAll(a, b);
    }
    return t;
  };
  const jsName = f => `js/${f.replace(/^=/, '').split('/').pop()}.js`;
  const assets = [
    ...list.map(f => [jsName(f), read(f)]),
    // 書体だけは、ほろるーむのものに置きかえる（色は horo.css で上書き）
    ...CSS.map(c => [`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8').replaceAll('M PLUS Rounded 1c', 'Zen Kaku Gothic New').replaceAll('Noto Sans JP', 'Zen Kaku Gothic New')]),
    ['css/horo.css', readFileSync(join(N, 'horo.css'), 'utf8')],
  ];
  const R = putAssets(dir, assets, files);
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `ほろるーむ ${isAdmin ? '管理者用' : '対戦シミュレーター'}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? 'ほろ管理' : 'ほろ'}${env === 'prod' ? '' : 'dev'}`;
  const theme = isAdmin ? (env === 'prod' ? '#1f5fd6' : '#f5c400') : '#1a1127';
  let html = readFileSync(join(N, 'index.html'), 'utf8');
  html = isAdmin
    ? html
        .replace(/<!--USER-->[\s\S]*?<!--\/USER-->/g, '')
        .replace(/<!--\/?ADMIN-->/g, '')
        .replace('<button data-view="cards">', '<button data-view="cards" class="on">')
        .replace('<section class="view on" id="v-play">', '<section class="view" id="v-play">')
        .replace('<section class="view" id="v-cards">', '<section class="view on" id="v-cards">')
    : html.replace(/<!--ADMIN-->[\s\S]*?<!--\/ADMIN-->/g, '').replace(/<!--\/?USER-->/g, '');
  html = html
    .replace('<html lang="ja">', `<html lang="ja"${isAdmin ? ' data-app="admin"' : ''}${env === 'prod' ? '' : ' data-env="dev"'}>`)
    .replace('<meta name="theme-color" content="#1b1b1f" />', `<meta name="theme-color" content="${theme}" />`)
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%APPVER%', HORO_VERSION)
    .replace('%L2%', isAdmin ? '管理者用' : '対戦シミュレーター')
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/${jsName(f)}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z0-9]+%/.test(html)) throw new Error('horo/index.html に置きかえ忘れがあります');
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: '#251a35', theme }, files);
  // 管理者用はいつもネットから読む（service worker は置かない）
  if (!isAdmin) putSw(dir, ns, files);
  console.log(`${env}/${app}: ${files.length} files, ${R}`);
}

// にじるーむ（src/niji/）。NIJISANJI 7 Colors Card Game。ユーザー用と管理者用。いまは開発用だけ
// カードの一覧と画像はリポジトリに入れない（Supabase の niji_master と master/niji/img/ から読む）
// 見た目（src/css/）と、カードゲームの中身によらない部分（対戦記録・配布・更新履歴・ログなど）は、ばぼるーむのファイルをそのまま使う。
// 表・関数の名前や画面の言葉だけ、下の表のとおりに置きかえる（置きかえる文字が見つからなければビルドを止める）
const NIJI_VERSION = '0.1.2';
const NIJI_JS = {
  head: ['=boot/00-config', '=boot/00-sb', '=shared/01-core', 'data', 'engine', 'cpu', 'base', '=shared/03-ui-common', '=shared/03b-dialog', 'filter'],
  user: ['=user/90-stubs'],
  mid: ['=shared/05a-sortable', '=shared/05b-deck-common', 'deck', 'cardlist', '=shared/06-records', '=shared/16a-backup', '=shared/16d-dist', '=shared/16e-changelog'],
  userB: ['=shared/16f-playlog', 'board', 'cutin', 'play', '=shared/16g-playhist', '=shared/16b-deck-lock', 'online', 'learn'],
  adminB: ['publish', 'import', 'admin', '=admin/21-users', '=admin/22-dist', '=admin/23-changelog', '=admin/24-playlog'],
  tail: ['=boot/00-auth', 'ui', 'main'],
};
const NIJI_SWAP = {
  '01-core': [['（オフライン）', '']],
  '00-auth': [['バボカ!!BREAK', 'にじるーむ'], ['株式会社タカラトミー', '株式会社タカラトミー・ANYCOLOR株式会社']],
  '16d-dist': [["'dist_decks'", "'niji_dist_decks'"]],
  '16e-changelog': [["'changelog'", "'niji_changelog'"]],
  '16f-playlog': [["'play_start'", "'niji_play_start'"], ["'play_end'", "'niji_play_end'"]],
  '21-users': [["'backup_times'", "'niji_save_times'"]],
  '22-dist': [["'dist_all'", "'niji_dist_all'"], ["'dist_set'", "'niji_dist_set'"], ["'dist_del'", "'niji_dist_del'"], ["'dist_add'", "'niji_dist_add'"]],
  '23-changelog': [["'log_all'", "'niji_log_all'"], ["'log_add'", "'niji_log_add'"], ["'log_set'", "'niji_log_set'"], ["'log_del'", "'niji_log_del'"]],
  '24-playlog': [["'play_stats'", "'niji_play_stats'"], ["'play_recent'", "'niji_play_recent'"]],
};
function buildNiji(env, app) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'niji');
  const isAdmin = app === 'niji-admin';
  const dir = join(OUT, env === 'prod' ? '' : 'dev', app);
  const ns = `babo:${env}:${app}:`;
  const files = [];
  // CFG.app は、共用ファイルの見分けに合わせて 'app'（ユーザー用）か 'admin'（管理者用）
  const cfg = configJs({ env, app: isAdmin ? 'admin' : 'app', game: 'niji', url: conf.url, key: conf.key, ns, ver: NIJI_VERSION });
  // 管理者の機能はユーザー用に入れない。対戦画面は管理者用に入れない
  const list = [...NIJI_JS.head, ...(isAdmin ? [] : NIJI_JS.user), ...NIJI_JS.mid, ...(isAdmin ? NIJI_JS.adminB : NIJI_JS.userB), ...NIJI_JS.tail];
  const read = f => {
    if (f === '=boot/00-config') return cfg;
    if (f[0] !== '=') return readFileSync(join(N, 'js', f + '.js'), 'utf8');
    let t = readFileSync(join(SRC, 'js', f.slice(1) + '.js'), 'utf8');
    for (const [a, b] of NIJI_SWAP[f.split('/')[1]] || []) {
      if (!t.includes(a)) throw new Error(`にじるーむ：${f} に ${a} が見つかりません`);
      t = t.replaceAll(a, b);
    }
    return t;
  };
  const jsName = f => `js/${f.replace(/^=/, '').split('/').pop()}.js`;
  const assets = [
    ...list.map(f => [jsName(f), read(f)]),
    // 書体だけは、にじるーむのものに置きかえる（色は niji.css で上書き）
    ...CSS.map(c => [`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8').replaceAll('M PLUS Rounded 1c', 'Zen Kaku Gothic New').replaceAll('Noto Sans JP', 'Zen Kaku Gothic New')]),
    ['css/niji.css', readFileSync(join(N, 'niji.css'), 'utf8')],
  ];
  const R = putAssets(dir, assets, files);
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `にじるーむ ${isAdmin ? '管理者用' : '対戦シミュレーター'}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? 'にじ管理' : 'にじ'}${env === 'prod' ? '' : 'dev'}`;
  const theme = isAdmin ? (env === 'prod' ? '#1f5fd6' : '#f5c400') : '#0b132c';
  let html = readFileSync(join(N, 'index.html'), 'utf8');
  html = isAdmin
    ? html
        .replace(/<!--USER-->[\s\S]*?<!--\/USER-->/g, '')
        .replace(/<!--\/?ADMIN-->/g, '')
        .replace('<button data-view="cards">', '<button data-view="cards" class="on">')
        .replace('<section class="view on" id="v-play">', '<section class="view" id="v-play">')
        .replace('<section class="view" id="v-cards">', '<section class="view on" id="v-cards">')
    : html.replace(/<!--ADMIN-->[\s\S]*?<!--\/ADMIN-->/g, '').replace(/<!--\/?USER-->/g, '');
  html = html
    .replace('<html lang="ja">', `<html lang="ja"${isAdmin ? ' data-app="admin"' : ''}${env === 'prod' ? '' : ' data-env="dev"'}>`)
    .replace('<meta name="theme-color" content="#1b1b1f" />', `<meta name="theme-color" content="${theme}" />`)
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%APPVER%', NIJI_VERSION)
    .replace('%L2%', isAdmin ? '管理者用' : '対戦シミュレーター')
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/${jsName(f)}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z0-9]+%/.test(html)) throw new Error('niji/index.html に置きかえ忘れがあります');
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: '#101a3a', theme }, files);
  // 管理者用はいつもネットから読む（service worker は置かない）
  if (!isAdmin) putSw(dir, ns, files);
  console.log(`${env}/${app}: ${files.length} files, ${R}`);
}

// おとるーむ（src/auto/。オートリカの対戦シミュレーター）。いまは開発用だけ
// カードの一覧と画像はリポジトリに入れない（Supabase の autorica_master と master/autorica/img/ から読む）。色と書体はばぼるーむと同じ
// 共用ファイルの使い方は、ほろるーむと同じ（下の表のとおりに置きかえる。見つからなければビルドを止める）
const AUTO_VERSION = '0.1.2';
const AUTO_JS = {
  head: ['=boot/00-config', '=boot/00-sb', '=shared/01-core', 'data', 'engine', 'cpu', 'base', '=shared/03-ui-common', '=shared/03b-dialog'],
  user: ['=user/90-stubs'],
  mid: ['cardlist', '=shared/06-records', '=shared/16a-backup', '=shared/16e-changelog'],
  userB: ['=shared/16f-playlog', 'play', '=shared/16g-playhist', 'online'],
  adminB: ['=admin/21-users', '=admin/23-changelog', '=admin/24-playlog', 'admin'],
  tail: ['=boot/00-auth', 'ui', 'main'],
};
const AUTO_SWAP = {
  '00-auth': [['バボカ!!BREAK', 'おとるーむ'], ['株式会社タカラトミー', 'amii games. ']],
  '06-records': [['デッキ', '機士']],
  '16g-playhist': [['デッキ', '機士']],
  '16e-changelog': [["'changelog'", "'autorica_changelog'"]],
  // このゲームには引き分け（winner = 2）がある
  '16f-playlog': [["'play_start'", "'autorica_play_start'"], ["'play_end'", "'autorica_play_end'"], ['if (!G.over) return null;', "if (!G.over) return null;\n  if (G.over.winner === 2) return 'draw';"]],
  '21-users': [["'backup_times'", "'autorica_save_times'"], ['バボカ!!BREAK', 'おとるーむ'], ["'../app/'", "'../autorica/'"]],
  '23-changelog': [["'log_all'", "'autorica_log_all'"], ["'log_add'", "'autorica_log_add'"], ["'log_set'", "'autorica_log_set'"], ["'log_del'", "'autorica_log_del'"]],
  '24-playlog': [["'play_stats'", "'autorica_play_stats'"], ["'play_recent'", "'autorica_play_recent'"]],
};
function buildAuto(env, app) {
  const conf = ENVS[env];
  noSecrets(env, conf);
  const N = join(SRC, 'auto');
  const isAdmin = app === 'autorica-admin';
  const dir = join(OUT, env === 'prod' ? '' : 'dev', app);
  const ns = `babo:${env}:${app}:`;
  const files = [];
  const cfg = configJs({ env, app: isAdmin ? 'admin' : 'app', game: 'autorica', url: conf.url, key: conf.key, ns, ver: AUTO_VERSION });
  // 管理者の機能はユーザー用に入れない。対戦画面は管理者用に入れない（cardlist は一覧の1行の見せ方だけを管理者用でも使う）
  const list = [...AUTO_JS.head, ...(isAdmin ? [] : AUTO_JS.user), ...AUTO_JS.mid, ...(isAdmin ? AUTO_JS.adminB : AUTO_JS.userB), ...AUTO_JS.tail];
  const read = f => {
    if (f === '=boot/00-config') return cfg;
    if (f[0] !== '=') return readFileSync(join(N, 'js', f + '.js'), 'utf8');
    let t = readFileSync(join(SRC, 'js', f.slice(1) + '.js'), 'utf8');
    for (const [a, b] of AUTO_SWAP[f.split('/')[1]] || []) {
      if (!t.includes(a)) throw new Error(`おとるーむ：${f} に ${a} が見つかりません`);
      t = t.replaceAll(a, b);
    }
    return t;
  };
  const jsName = f => `js/${f.replace(/^=/, '').split('/').pop()}.js`;
  const assets = [...list.map(f => [jsName(f), read(f)]), ...CSS.map(c => [`css/${c}.css`, readFileSync(join(SRC, 'css', c + '.css'), 'utf8')]), ['css/auto.css', readFileSync(join(N, 'auto.css'), 'utf8')]];
  const R = putAssets(dir, assets, files);
  putIcons(dir, env, join(N, 'icons'), files);
  const title = `おとるーむ ${isAdmin ? '管理者用' : '対戦シミュレーター'}${env === 'prod' ? '' : '（開発）'}`;
  const short = `${isAdmin ? 'おと管理' : 'おと'}${env === 'prod' ? '' : 'dev'}`;
  const theme = isAdmin ? (env === 'prod' ? '#1f5fd6' : '#f5c400') : '#1b1b1f';
  let html = readFileSync(join(N, 'index.html'), 'utf8');
  html = isAdmin
    ? html
        .replace(/<!--USER-->[\s\S]*?<!--\/USER-->/g, '')
        .replace(/<!--\/?ADMIN-->/g, '')
        .replace('<button data-view="cards">', '<button data-view="cards" class="on">')
        .replace('<section class="view on" id="v-play">', '<section class="view" id="v-play">')
        .replace('<section class="view" id="v-cards">', '<section class="view on" id="v-cards">')
    : html.replace(/<!--ADMIN-->[\s\S]*?<!--\/ADMIN-->/g, '').replace(/<!--\/?USER-->/g, '');
  html = html
    .replace('<html lang="ja">', `<html lang="ja"${isAdmin ? ' data-app="admin"' : ''}${env === 'prod' ? '' : ' data-env="dev"'}>`)
    .replace('<meta name="theme-color" content="#1b1b1f" />', `<meta name="theme-color" content="${theme}" />`)
    .replace('%CSP%', csp(conf, null))
    .replace('%TITLE%', title)
    .replace('%SHORT%', short)
    .replace('%APPVER%', AUTO_VERSION)
    .replace('%L2%', isAdmin ? '管理者用' : '対戦シミュレーター')
    .replace('%SCRIPTS%', list.map(f => `<script src="${R}/${jsName(f)}"></script>`).join('\n    '))
    .replace(/href="css\//g, `href="${R}/css/`);
  if (/%[A-Z0-9]+%/.test(html)) throw new Error('auto/index.html に置きかえ忘れがあります');
  writeFileSync(join(dir, 'index.html'), html);
  files.push('./', 'index.html');
  putManifest(dir, { title, short, bg: isAdmin ? '#fffdf3' : '#0e0e10', theme }, files);
  if (!isAdmin) putSw(dir, ns, files); // 管理者用はいつもネットから読む
  console.log(`${env}/${app}: ${files.length} files, ${R}`);
}

rmSync(OUT, { recursive: true, force: true });
const only = process.argv[2]; // node build.mjs dev ／ prod （なしなら両方）
for (const env of only ? [only] : ['prod', 'dev']) {
  for (const app of ['app', 'admin']) build(env, app);
  for (const app of ['horo', 'horo-admin']) buildHoro(env, app);
  // ドロボーにゃんこは開発用だけ（main ブランチには元のファイルも置かない）
  if (env === 'dev') {
    if (existsSync(join(SRC, 'nyanko'))) buildNyanko(env);
    if (existsSync(join(SRC, 'nyanko-admin'))) buildNyankoAdmin(env);
    // おとるーむも、いまは開発用だけ（本番に出すと決まったら、上の ほろるーむ と同じ並びに移す）
    if (existsSync(join(SRC, 'auto'))) for (const app of ['autorica', 'autorica-admin']) buildAuto(env, app);
    // にじるーむも、いまは開発用だけ
    if (existsSync(join(SRC, 'niji'))) for (const app of ['niji', 'niji-admin']) buildNiji(env, app);
  }
}
writeFileSync(
  join(OUT, 'index.html'),
  `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0; url=app/"><title>バボカ!!BREAK</title><a href="app/">対戦シミュレーターを開く</a></html>`,
);
writeFileSync(join(OUT, '.nojekyll'), '');
writeFileSync(join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

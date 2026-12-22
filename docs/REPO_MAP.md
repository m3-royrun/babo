# リポジトリの地図（REPO_MAP）

「どこに何があるか」「この機能を直すならどのファイルか」をまとめたものです。
`develop` の `5d48767`（バボカ Ver.1.2.26、2026-12-21）をもとにした内容です。作業ルールは [CLAUDE.md](../CLAUDE.md)、安全対策は [SECURITY.md](../SECURITY.md) を見てください。

## 1. 最初に知っておくこと

- フレームワークも npm パッケージも使わない、素の JavaScript の PWA。`node build.mjs` で `src/` からアプリを作る
- **`src/components/`・`src/lib/supabase`・APIルートは存在しない**。相当するものは次のとおり

| よくある構成 | このリポジトリでの相当 |
| --- | --- |
| `src/components/`（画面の部品） | `src/index.html`（画面の枠）＋ `src/js/shared/`・`src/js/admin/` の描画関数 ＋ `src/css/` |
| `src/lib/supabase`（通信の窓口） | `src/js/boot/00-sb.js`（`SB`。fetch だけで書いた小さなクライアント） |
| APIルート | Postgres の関数（RPC。`supabase/migrations/`）と Edge Function `supabase/functions/admin-users/` |
| 環境変数 | `config/envs.json`（Supabase の URL と公開キー） |

- JS は import / export を使わず、トップレベルの変数・関数を全ファイルで共有する。**読み込む順番は `build.mjs` の `JS` で決まる**（ファイル名の番号順とは一部ちがう）
- JS・CSS のファイルを足したら、`build.mjs` の `JS`・`CSS` にも足す（`auth.css` 以外の CSS は `src/index.html` の `<link>` にも）

## 2. フォルダ構成

```text
babo/
├─ build.mjs                 ビルド（アプリの版 APP_VERSION・読み込み順・CSP・manifest）
├─ config/envs.json          本番・開発の Supabase の URL と公開キー
├─ src/
│  ├─ index.html             全画面の枠（<!--USER--> / <!--ADMIN--> で出し分け）
│  ├─ sw.js                  service worker（オフライン用キャッシュ）
│  ├─ icons/                 アイコン（prod-* 本番 / dev-* 開発）
│  ├─ css/                   見た目
│  ├─ nyanko/                ドロボーにゃんこ（開発用だけ）
│  ├─ nyanko-admin/          ドロボーにゃんこ 管理者用（開発用だけ）
│  ├─ rokkoku/               六刻の魔宴（開発用だけ）
│  └─ js/
│     ├─ boot/               通信・ログイン
│     ├─ shared/             両方のアプリで使う（16b だけは管理者用のみ）
│     ├─ admin/              管理者用アプリだけ
│     └─ user/               ユーザー用アプリだけ（空の呼び出し口）
├─ supabase/
│  ├─ migrations/            データベースの変更（SQL）
│  └─ functions/admin-users/ アカウント発行の Edge Function
├─ .github/workflows/deploy.yml  GitHub Pages への公開
├─ docs/REPO_MAP.md          このファイル
├─ CLAUDE.md / README.md / SECURITY.md
└─ dist/                     ビルドの出力（git には入れない）
```

### ビルドで作られるアプリ

| 出力 | 環境 | 用途 | 元のブランチ |
| --- | --- | --- | --- |
| `dist/app/` | 本番 | ユーザー用 | `main` |
| `dist/admin/` | 本番 | 管理者用 | `main` |
| `dist/dev/app/` | 開発 | ユーザー用 | `develop` |
| `dist/dev/admin/` | 開発 | 管理者用 | `develop` |
| `dist/dev/nyanko/` | 開発 | ドロボーにゃんこ | `develop` |
| `dist/dev/nyanko-admin/` | 開発 | ドロボーにゃんこ 管理者用 | `develop` |
| `dist/dev/rokkoku/` | 開発 | 六刻の魔宴 | `develop` |

`develop` が無いときは、開発用も `main` から作られる。`00-config.js`（`CFG`）は `src/` には無く、ビルドのときに作られる。

### ブランチと入っているもの

| ブランチ | 環境 | バボカ | ドロボーにゃんこ | 六刻の魔宴 |
| --- | --- | --- | --- | --- |
| `main` | 本番 | ○ | × | × |
| `develop` | 開発 | ○ | ○ | ○ |

`develop` を `main` に丸ごとマージすると、2つのゲームも本番側に入ってしまう。**本番に出すのはバボカの変更だけを選ぶ**。

## 3. バボカの機能ごとの担当ファイル（逆引き）

JS は `src/js/`、CSS は `src/css/` からの場所です。

### ユーザーが使う機能

| 機能 | 主な JS | CSS | サーバー側 |
| --- | --- | --- | --- |
| 起動 | `shared/17-main.js` | `base.css` | ― |
| ログイン・締め出しの確認 | `boot/00-auth.js` | `auth.css` | Auth、`profiles` |
| 上のタブ・画面切替 | `shared/03-ui-common.js`（`show`） | `base.css` | ― |
| カードリスト | `shared/19-cardlist.js` | `deck.css` | ― |
| カードの詳細表示 | `shared/03-ui-common.js`（`cardDlg`） | `dialog.css` | ― |
| デッキの一覧・編集・画像保存 | `shared/05-deck.js` | `deck.css` | ― |
| 対戦準備・モードの選択 | `shared/07-setup.js`（`MODES`） | `records.css` | ― |
| 対戦の進行・一手戻す | `shared/08-engine.js` | ― | ― |
| 対戦画面の表示 | `shared/14-render.js` | `game.css` | ― |
| 対戦画面の操作（スワイプ・タップ） | `shared/15-input.js` | `game.css` | ― |
| スキルの処理 | `shared/09`〜`12`（下の表） | `dialog.css` | ― |
| CPU の判断・先読み | `shared/13-cpu.js` | ― | ― |
| オンライン対戦 | `shared/16c-online.js` | `records.css`・`game.css` | `create_room` / `join_room` / `close_room`、Realtime |
| 対戦記録・集計 | `shared/06-records.js` | `records.css` | ― |
| バックアップ・表示名の変更 | `shared/16a-backup.js` | ― | `save_backup` / `load_backup` / `backup_info` / `set_display_name` |
| 配布デッキの受け取り | `shared/16d-dist.js` | ― | `dist_decks` を読む |
| 更新履歴・新着バッジ | `shared/16e-changelog.js` | `utils.css` | `changelog` を読む |

### 裏で動く機能

| 機能 | 主な JS | サーバー側 |
| --- | --- | --- |
| Supabase との通信 | `boot/00-sb.js`（`SB`） | 全部 |
| マスタの取得・画像のキャッシュ | `shared/02-data.js` | `master_meta`、Storage `master` |
| 対戦のログの送信 | `shared/16f-playlog.js` | `play_start` / `play_end` |
| プレイ学習の記録の送信 | `shared/18-learn-rec.js` | `learn_put` / `learn_del` |
| オフライン対応 | `src/sw.js`（登録は `shared/17-main.js`） | ― |

### 管理者用の機能（「管理者用」画面のタブ）

タブの切替は `admin/04-admin.js`、見た目は主に `admin.css` です。

| タブ | 主な JS | サーバー側 |
| --- | --- | --- |
| カード一覧（編集・取り込み・書き出し） | `admin/04-admin.js` | ―（公開するまで端末の中） |
| 公開（マスタ公開・開発用への反映） | `admin/20-publish.js` | `bump_master`、Storage `master` |
| アカウント | `admin/21-users.js` | Edge Function `admin-users`、`backup_times` |
| デッキ配布 | `admin/22-dist.js` | `dist_add` / `dist_all` / `dist_set` / `dist_del` |
| 更新履歴 | `admin/23-changelog.js` | `log_add` / `log_all` / `log_set` / `log_del` |
| ログ | `admin/24-playlog.js` | `play_stats` / `play_recent` |
| 点検 | `admin/04-admin.js`（`checkItems`・`renderCheck`） | ― |
| 自己テスト | `admin/16-selftest.js` | ― |
| プレイ学習 | `admin/18-learn.js` | `learn_games_all` / `learn_moves_page` / `learn_purge` |

端末データのファイル引き継ぎ（書き出し・読み込み）は `shared/16b-localdata.js`。`shared/` にあるが、管理者用アプリにだけ入る。

### スキルを直すとき

| 直したいこと | ファイル | 見る場所 |
| --- | --- | --- |
| テキストの読み取り、カードの絞り込み、選択ダイアログ、カードの移動 | `shared/09-skill-base.js` | `parseSk`、`fMatch`、`pick`、`moveTo` |
| 条件（〜の場合） | `shared/10-skill-run.js` | `ATOM_RULES` |
| コスト（〜すれば使える） | `shared/10-skill-run.js` | `COST_RULES` |
| 1つの文の効果 | `shared/11-skill-effects.js` | `CLAUSE_RULES` |
| 文をまたぐ効果 | `shared/11-skill-effects.js` | `EFFECT_SPLITS` |
| キーワード（ドシャットなど） | `shared/11-skill-effects.js` | `KEYWORDS` |
| 次の相手のターン中の効果 | `shared/11-skill-effects.js` | `NEXT_TURN_RULES` |
| 手札から使う・誘発（〜した時）・同時発生 | `shared/12-skill-trigger.js` | `useHand`、`trigHits`、`resolvePend` |

新しい書き方のカードには、該当するルール表に1行足すのが基本。直したあとは管理者用の「自己テスト」で確かめる。

## 4. そのほかのファイル

| ファイル | 役割 |
| --- | --- |
| `src/js/shared/01-core.js` | 全ファイルが使う小道具（`$`、`esc`、`store`、`rx` など） |
| `src/js/shared/03b-dialog.js` | 共通のダイアログ（`openDlg`・`confirmDlg`）、パラレル判定 |
| `src/js/user/90-stubs.js` | 管理者用の関数の空の呼び出し口 |
| `src/css/base.css` | 共通の見た目、ヘッダー、アプリと環境ごとの色 |
| `src/css/dialog.css` | ダイアログ |
| `src/css/utils.css` | 補助クラス、新着バッジ、更新履歴、ログの表 |

## 5. Supabase

### 表と関数

`public` の表と、それを使う関数です。「作った SQL」は `supabase/migrations/` のファイル名の末尾の番号です。

| 表 | 中身 | 関数（RPC） | 作った SQL |
| --- | --- | --- | --- |
| `profiles` | 招待された人・役割・停止 | `set_display_name` | 01（関数は 06） |
| `master_meta` | マスタの版 | `bump_master` | 01・02 |
| `signup_tickets` | アカウントの発行チケット | ―（Edge Function だけが使う） | 04 |
| `backups` | 1人1つのバックアップ | `save_backup` / `load_backup` / `backup_info` / `backup_times` | 06・17 |
| `rooms` | オンライン対戦のルーム | `create_room` / `join_room` / `close_room` | 07 |
| `dist_decks` | 配布デッキ | `dist_add` / `dist_all` / `dist_set` / `dist_del` | 08・09 |
| `learn_moves`・`learn_games` | プレイ学習の記録 | `learn_put` / `learn_del` / `learn_games_all` / `learn_moves_page` / `learn_purge` | 08・09・11 |
| `changelog` | 更新履歴 | `log_add` / `log_all` / `log_set` / `log_del` | 12 |
| `play_log` | 対戦のログ | `play_start` / `play_end` / `play_stats` / `play_recent` | 13 |

- 権限の判定は `private.is_member()` / `private.is_admin()`（02）
- サインアップの禁止は 03・04、権限の調整は 05・10・14
- 番号 15・16 はドロボーにゃんこ用（下の7章）。**開発用のデータベースにだけ当てる**
- Storage の `master`（非公開）には、`cards.json`・カード画像・`history/`（過去の `cards.json`）が入る

### Edge Function `admin-users`

`supabase/functions/admin-users/index.ts`。呼べるのは管理者だけで、`action` で操作を選ぶ。

| `action` | 操作 |
| --- | --- |
| `list` | 一覧 |
| `create` | 発行 |
| `reset_password` | パスワードの変更 |
| `set_disabled` | 停止・再開 |
| `rename` | 表示名の変更 |
| `delete` | 削除 |

## 6. 端末に保存するもの

`localStorage` と IndexedDB の名前の頭には `babo:<env>:<app>:` が付き、環境とアプリごとに分かれます。
下の localStorage の名前はコードでの書き方です。`store` が `vbsim.` を取り除くので、実際のキーは `vbsim.decks` なら `babo:prod:app:decks` のようになります。

| 置き場 | 名前 | 中身 | 担当 |
| --- | --- | --- | --- |
| localStorage | `session` | ログイン情報 | `boot/00-sb.js` |
| localStorage | `vbsim.cards`・`vbsim.masterMeta` | マスタのキャッシュ | `shared/02-data.js` |
| localStorage | `vbsim.decks` | デッキ | `shared/02-data.js` |
| localStorage | `vbsim.recs` | 対戦記録 | `shared/06-records.js` |
| localStorage | `vbsim.learnQ` | 学習の記録の送信待ち | `shared/18-learn-rec.js` |
| localStorage | `vbsim.distGot` | 受け取り済みの配布デッキ | `shared/16d-dist.js` |
| localStorage | `vbsim.unsynced`・`vbsim.pubDel` | まだ公開していないカードの変更 | `admin/20-publish.js` |
| IndexedDB | `vbsim` | カード画像 | `shared/02-data.js` |
| IndexedDB | `learn` | 旧アプリから引き継いだ学習の記録 | `admin/18-learn.js` |

このほか、並び順や列数などの表示設定も `vbsim.*` に保存する。

## 7. 開発用だけのゲーム

どちらも `develop` で完結し、本番には出さない。ビルドは `build.mjs` の `buildNyanko`・`buildNyankoAdmin`・`buildRokkoku`。

### ドロボーにゃんこ

ばぼるーむと同じアカウントで遊ぶミニゲーム。通信は `src/js/boot/00-sb.js` を一緒に使うので、**このファイルを直すとゲームにも影響する**。

| ファイル | 役割 |
| --- | --- |
| `src/nyanko/index.html` | 画面の枠と見た目 |
| `src/nyanko/cloud.js` | ログイン、セーブの保存と読み込み |
| `src/nyanko/game.js` | ゲーム本体（ステージ・ガチャ・衣装・描画） |
| `src/nyanko/auth.css` | ログイン画面の見た目 |
| `src/nyanko-admin/index.html`・`admin.js` | 管理者用（ユーザー・コイン調整・ログ・ガチャ金額） |

| 表 | 中身 | 作った SQL |
| --- | --- | --- |
| `nyanko_saves` | セーブデータ（1人1つ） | 15 |
| `nyanko_config` | ガチャの金額 | 16 |
| `nyanko_log` | ログ | 16 |
| `nyanko_grants` | コインの調整（受け取り待ち） | 16 |

表は直接さわらず、`nyanko_*` の関数だけを通す。

### 六刻の魔宴

2人用カードゲーム。ログインも通信もなく、Supabase は使わない。

| ファイル | 役割 |
| --- | --- |
| `src/rokkoku/index.html` | 画面の枠と見た目 |
| `src/rokkoku/game.js` | ゲーム本体（カードデータ・対戦・図鑑・印刷） |
| `src/rokkoku/img/` | カードの絵と裏面の紋章 |
| `src/rokkoku/auth.css` | 開発用の印の見た目 |

図鑑で変えた数値（`rokkoku:edits:v1`）と自作カード（`rokkoku:custom:v1`）は、端末の localStorage にだけ保存する。

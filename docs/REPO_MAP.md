# リポジトリの地図

どこに何があるか、どの機能をどのファイルが担当しているかの一覧です。作業のルールは `CLAUDE.md`、安全対策は `SECURITY.md` を見てください。

## はじめに知っておくこと

React や Next.js は使わず、素の HTML・CSS・JavaScript を `build.mjs` でまとめています。よくある構成とは、次のように対応します。

| よくある構成 | このリポジトリでは |
| --- | --- |
| `src/components/` | なし。画面は `src/js/shared/`（ばぼるーむ）と、各ゲームの `game.js` が描く |
| `src/lib/supabase` | `src/js/boot/00-sb.js`（Supabase との通信はここに集めている） |
| APIルート | なし。Supabase の関数（`supabase/migrations/` の SQL）と Edge Function（`supabase/functions/`） |
| 環境変数 | `config/envs.json`（公開キーだけ。秘密の鍵は入れない） |

## フォルダ構成

```text
.
├── build.mjs               ビルド（dist/ に全アプリを作る）。各アプリの版の番号もここ
├── config/envs.json        本番・開発の Supabase の URL と公開キー
├── docs/REPO_MAP.md        このファイル
├── .github/workflows/      deploy.yml：main と develop を GitHub Pages に置く
├── src/
│   ├── index.html          ばぼるーむの画面の土台（ユーザー用・管理者用で共通）
│   ├── sw.js               PWA のキャッシュ（全アプリで共通。管理者用の一部を除く）
│   ├── css/                ばぼるーむの見た目
│   ├── icons/              ばぼるーむのアイコン
│   ├── js/
│   │   ├── boot/           Supabase との通信・ログイン
│   │   ├── shared/         ユーザー用・管理者用で共通
│   │   ├── admin/          管理者用だけ
│   │   └── user/           ユーザー用だけ（管理者機能の空の呼び出し口）
│   ├── rokkoku/            六刻の魔宴
│   ├── nyanko/             ドロボーにゃんこ
│   ├── nyanko-admin/       ドロボーにゃんこの管理者用
│   └── horo/               ほろるーむ（ホロビートカードゲーム。ユーザー用・管理者用）
└── supabase/
    ├── migrations/         データベースの変更（SQL。番号順に当てる）
    └── functions/          Edge Function
```

ドロボーにゃんこ・六刻の魔宴（`src/nyanko/`・`src/nyanko-admin/`・`src/rokkoku/`・`…0015`・`…0016` の SQL）は develop ブランチだけにあり、main にはありません。

`dist/` はビルドで作られるので、手で直しません（Git にも入りません）。

## アプリと元のファイル

| アプリ | 本番／開発の場所 | 元 | 通信 |
| --- | --- | --- | --- |
| ばぼるーむ（ユーザー用） | `/app/`・`/dev/app/` | `src/index.html`、`src/js/`、`src/css/` | Supabase |
| ばぼるーむ（管理者用） | `/admin/`・`/dev/admin/` | 同上＋`src/js/admin/` | Supabase |
| ドロボーにゃんこ | 開発だけ：`/dev/nyanko/` | `src/nyanko/` | Supabase |
| にゃんこ管理者用 | 開発だけ：`/dev/nyanko-admin/` | `src/nyanko-admin/` | Supabase |
| 六刻の魔宴 | 開発だけ：`/dev/rokkoku/` | `src/rokkoku/` | なし |
| ほろるーむ（ユーザー用） | `/horo/`・`/dev/horo/` | `src/horo/` | Supabase |
| ほろるーむ（管理者用） | `/horo-admin/`・`/dev/horo-admin/` | 同上 | Supabase |

## 六刻の魔宴（`src/rokkoku/`）

| ファイル | 担当 |
| --- | --- |
| `game.js` | ゲーム本体（データ・進行・効果・CPU・画面・保存の全部） |
| `index.html` | 画面の土台と、カード・盤面・印刷・演出の CSS |
| `auth.css` | 「開発用」バッジなどの小さな CSS |
| `img/` | カードの絵（`カードのキー.jpg`）と紋章 `emblem.svg` |
| `icons/` | アプリのアイコン（本番・開発） |

### `game.js` の中の担当

| 機能 | 探す名前 |
| --- | --- |
| 端末への保存・値の確かめ | `store`・`listOf`・`esc`・`plain` |
| カードのデータ・テキスト | `CARDS`（変えられる数値の名前は `LB`） |
| 図鑑で変えた数値 | `BASE`・`saveEdits`・`resetCard`・`editCard` |
| 自作カード | `okCust`・`custDef`・`custEdit` |
| 自作カードの処理チェック | `readEffect`（表は `CE_COND`・`CE_EFF`・`CE_TRAIT`・`CE_TAG`、例は `CE_HELP`） |
| 「調整中」タグ | `WIP`・`toggleWip` |
| 固定の枚数・MP勝利の選択肢 | `START_ASH`・`HAND`・`AREA`・`COPIES`・`MP_WINS`・`MP_WIN` |
| カードを描く | `cardFull`・`cardMid`・`cardBack` |
| 選択画面・確認 | `modal`・`ask`・`confirmBox` |
| ターンの進行 | `run` → `mainPhase` → `actionPhase` → `acquirePhase` → `refresh` |
| カードの効果 | `EFFECT`・`runCard`（共通の部品は `discardHand`・`addBonus` など） |
| 勝敗 | `mpWinCheck`・`judgeLast`・`finish`・`winText` |
| CPU の判断 | `cpuPlay`・`ccTarget`・`acquirePhase` の中 |
| 1手戻る | `pushHist`・`undo` |
| 対戦履歴 | `HIST`・`saveHist`・`renderHist` |
| 準備画面・サプライ選択 | `renderSetup`・`renderSupply`・`fillRandom` |
| サプライの検索・絞り込み | `filtered`・`filterBar`・`F_STATE` |
| サプライ記録 | `SETS`・`setsHTML`・`onSet`・`DEFAULT_SUPPLY`（おすすめ） |
| 図鑑・対戦画面 | `renderCards`・`renderGame` |
| 印刷 | `printSheets`（共通）・`printView`（カード）・`rulesPrint`（ルール） |
| ルールの文章 | `rulesHTML` |
| BGM・効果音・演出 | `BGM`・`sfx`・`fxSummon`・`fxAwake`・`fxFinale` |

カードを1種類足す時に触る場所：`CARDS`・`LB`（数値の名前）・`EFFECT`・`cpuPlay`・`img/`。サプライの一覧や枚数は `CARDS` から自動で決まります。

## ばぼるーむ（`src/js/`）

| 機能 | 担当ファイル |
| --- | --- |
| Supabase との通信 | `boot/00-sb.js` |
| ログイン | `boot/00-auth.js` |
| 共通の小道具（`esc` など） | `shared/01-core.js` |
| カードのデータ・マスタのキャッシュ | `shared/02-data.js` |
| カード表示の部品・タブの切替 | `shared/03-ui-common.js` |
| ダイアログ | `shared/03b-dialog.js` |
| デッキの編集・絞り込み・ラベル・デッキ画像 | `shared/05-deck.js`（`deckCheck`・`deckFilter`・`renderDecks`・`deckImage`。枚数は `DECK_N`） |
| デッキの一覧・下書きの保存・画像の書き出し（ほろるーむと共用） | `shared/05b-deck-common.js`（`renderDeckList`・`sortedDecks`・`saveDraft`・`deckImageURL`） |
| 一覧の並べ替え（つかんで動かす。ほろるーむと共用） | `shared/05a-sortable.js`（`makeSortable`。見た目は `deck.css` の `.sorting`） |
| カードリスト | `shared/19-cardlist.js` |
| 対戦記録 | `shared/06-records.js` |
| 対戦の準備 | `shared/07-setup.js` |
| ゲームの進行・一手戻す | `shared/08-engine.js` |
| スキル | `shared/09-skill-base.js`（読み取り）・`10-skill-run.js`（条件・コスト）・`11-skill-effects.js`（効果）・`12-skill-trigger.js`（発動・誘発） |
| CPU の判断 | `shared/13-cpu.js` |
| 対戦画面 | `shared/14-render.js`（描画）・`15-input.js`（操作） |
| サーバーへのバックアップ | `shared/16a-backup.js` |
| 端末データの書き出し・読み込み | `shared/16b-localdata.js`（管理者用だけに入る） |
| オンライン対戦 | `shared/16c-online.js` |
| オンライン対戦の「デッキ確定」（デッキ・名前・モードの固定。ほろるーむと共用） | `shared/16b-deck-lock.js`（`deckLock`。見た目は `records.css` の `.sdlock`） |
| 配布デッキ | `shared/16d-dist.js`（受け取り）・`admin/22-dist.js`（配布） |
| 更新履歴 | `shared/16e-changelog.js`（表示）・`admin/23-changelog.js`（管理） |
| プレイ履歴（「試合開始」の下。自動でこの端末に残る。ほろるーむと共用） | `shared/16g-playhist.js`（並べ替え `PLH_SORT`・絞り込み `PLH_FLT`・削除 `plhDelete`）。スコアなどゲームごとの値は `playInfo`・`PLH_UNIT`（ばぼるーむは `07-setup.js`、ほろるーむは `horo/js/play.js`） |
| 対戦のログ | `shared/16f-playlog.js`（送信）・`admin/24-playlog.js`（閲覧） |
| プレイ学習 | `shared/18-learn-rec.js`（記録）・`admin/18-learn.js`（閲覧・書き出し） |
| 起動 | `shared/17-main.js` |
| カード管理・点検 | `admin/04-admin.js` |
| 自己テスト | `admin/16-selftest.js` |
| マスタの公開 | `admin/20-publish.js` |
| アカウントの発行 | `admin/21-users.js` |
| 管理者機能の空の呼び出し口 | `user/90-stubs.js` |

見た目は `src/css/` にあります：`base`（色・土台）・`game`（対戦）・`deck`（デッキ）・`records`（対戦記録）・`dialog`（ダイアログ）・`admin`（管理者用）・`auth`（ログイン）・`utils`（小物）。

## ドロボーにゃんこ

| 機能 | 担当ファイル |
| --- | --- |
| ゲーム本体 | `src/nyanko/game.js`・`src/nyanko/index.html` |
| ログイン・セーブ・ログの送信 | `src/nyanko/cloud.js`（通信は `src/js/boot/00-sb.js` を共用） |
| 管理者用（ユーザー・コイン・ログ・ガチャの金額） | `src/nyanko-admin/admin.js`・`src/nyanko-admin/index.html` |

## ほろるーむ（`src/horo/`）

ホロビートカードゲームの対戦シミュレーター。見た目（`src/css/` 全部）と、カードゲームの中身によらない部分は、**ばぼるーむのファイルをそのまま使います**。どのアプリに何を入れるかは `build.mjs` の `HORO_JS`、表・関数の名前や言葉の置きかえは `HORO_SWAP`（置きかえる文字が見つからないとビルドが止まる）。

- 共用：`00-sb`・`00-auth`・`01-core`・`03-ui-common`・`03b-dialog`・`05a-sortable`・`05b-deck-common`・`06-records`・`16b-deck-lock`・`16a-backup`・`16d-dist`・`16e-changelog`・`16f-playlog`・`16g-playhist`、管理者用は `21-users`・`22-dist`・`23-changelog`・`24-playlog`。**ここを直すと、ほろるーむにも効きます**（逆に、ほろるーむだけの都合でここを直さない）
- 色は `horo.css` の先頭で変数を上書き、書体は `buildHoro` で置きかえ（配置だけがばぼるーむと同じ）
- カードの効果の文：マスタの `tx`（公式の文）を `base.js` の `buildDB` が `text` に入れる。無ければ効果コードの要約（`sum` の印つき）
- 共用ファイルが使う名前（`DB`・`card`・`DECKS`・`saveDecks`・`IMG`・`rerender` など）は `base.js`、同じ名前の関数の置きかえ（`cardInfo`・`renderWho`・`backupDlg`）は `ui.js`

| 機能 | 担当ファイル（`src/horo/js/`） | 入るアプリ |
| --- | --- | --- |
| 種族の表・カード1行の読み書き | `data.js` | 両方 |
| ルール・進行・効果コード | `engine.js`（書き方の表は `TIMING`・`CONDN`・`STATN`・`ACTN`） | 両方 |
| CPU の判断 | `cpu.js` | 両方 |
| マスタの受け取り・画像のキャッシュ・デッキの保存・アカウントへの自動保存・はじめのデッキ（1回だけ追加）・前の版からの引っ越し | `base.js`（`initMaster`・`loadImgs`・`sync`・`mergeIn`・`addStarters`） | 両方 |
| カードの絞り込み・並べ替え | `filter.js`（項目は `FROWS`、並べ替えは `FSORT`） | 両方 |
| デッキの編集・デッキ画像 | `deck.js`（`deckCheck`・`canAdd`・`renderDecks`・`deckImage`）。一覧・保存・並べ替えは `shared/05b-deck-common.js`・`05a-sortable.js` | 両方 |
| カードリスト | `cardlist.js` | 両方 |
| カードの詳細・盤面のカード1枚・保存の画面 | `ui.js` | 両方 |
| 盤面の描き方 | `board.js`（`boardH`・`linesH`） | ユーザー用 |
| 対戦中の大きな表示（第○ラインのバトル・エナドロー・オーバービート・トリガー） | `cutin.js` | ユーザー用 |
| 対戦の準備・進行・操作の欄・1手戻す・決着・対戦中のログ（右上の「ログ」） | `play.js`（`startGame`・`actH`・`logDlg`・`pickH`＝カードを大きく出して選ぶ画面・`renderGame`・`fitHand`） | ユーザー用 |
| オンライン対戦 | `online.js`（`onEncode`・`onDecode`・`Online`） | ユーザー用 |
| プレイ学習の送信 | `learn.js` | ユーザー用 |
| 下書き・マスタの公開・はじめのデッキ | `publish.js`（`setEnt`・`putImg`・`publish`） | 管理者用 |
| カード編集・画像・点検・自己テスト・プレイ学習の一覧 | `admin.js` | 管理者用 |
| ブックマークレット・効果文の変換・取り込み | `import.js`（`hbBookmarklet`・`text2fx`・`planImport`） | 管理者用 |
| 起動 | `main.js` | 両方 |

効果の種類を足す時に触る場所：`engine.js` の表と `cond()`・`run()`、`import.js` の `text2fx`、必要なら `cpu.js`。

### デッキ画面を直す時

| 直したいこと | 直す場所 |
| --- | --- |
| 一覧・並び順・保存・並べ替えの動き | `shared/05b-deck-common.js`・`05a-sortable.js`（1回直せば両方に効く） |
| 枚数の決まり・カードの見せ方・デッキ画像の絵 | ばぼるーむは `shared/05-deck.js`、ほろるーむは `horo/js/deck.js`（別々に直す） |
| 配置・大きさ・影 | `src/css/deck.css`（両方に効く。ほろるーむの色だけは `horo.css`） |

共用ファイルを足す時は、`build.mjs` の `JS`（ばぼるーむ）と `HORO_JS`（ほろるーむ）の両方に、使う側より前の順で書きます。

## サーバー側（`supabase/`）

`functions/admin-users/index.ts` はアカウントの発行・停止・削除をする Edge Function です。表は直接さわらせず、下の関数を通します。

| 機能 | 表 | 関数 | SQL（`migrations/`） |
| --- | --- | --- | --- |
| メンバー・権限・マスタ | `profiles`・`master_meta` | `is_member`・`is_admin`・`bump_master` | `…0001_init`・`…0002_private_helpers` |
| 招待なしの登録を止める | `signup_tickets` | `block_uninvited_signup` | `…0003_block_signup`・`…0004_signup_tickets` |
| バックアップ・表示名 | `backups` | `save_backup`・`load_backup`・`backup_info`・`backup_times`・`set_display_name` | `…0006_backups_and_names`・`…0017_backup_times` |
| オンライン対戦 | `rooms` | `create_room`・`join_room`・`close_room` | `…0007_online_rooms` |
| 配布デッキ | `dist_decks` | `dist_add`・`dist_all`・`dist_set`・`dist_del` | `…0008_dist_decks_and_learn`・`…0009_dist_learn_rpc` |
| プレイ学習 | `learn_moves`・`learn_games` | `learn_put`・`learn_del`・`learn_games_all`・`learn_moves_page`・`learn_purge` | `…0008`・`…0009`・`…0011_learn_put_limits` |
| 更新履歴 | `changelog` | `log_add`・`log_all`・`log_set`・`log_del` | `…0012_changelog` |
| 対戦のログ | `play_log` | `play_start`・`play_end`・`play_stats`・`play_recent` | `…0013_play_log` |
| にゃんこのセーブ | `nyanko_saves` | `nyanko_save`・`nyanko_load` | `…0015_nyanko_saves` |
| にゃんこの管理 | `nyanko_config`・`nyanko_log`・`nyanko_grants` | `nyanko_config_*`・`nyanko_log_*`・`nyanko_grant*`・`nyanko_claim`・`nyanko_stats`・`nyanko_admin_users` | `…0016_nyanko_admin` |
| ほろるーむ（カードの一覧・公開の控え・デッキと記録） | `horo_master`・`horo_master_history`・`horo_saves` | `horo_master_get`・`horo_master_put`・`horo_save`・`horo_load` | `…0018_horo` |
| ほろるーむ（配布デッキ・更新履歴・対戦のログ・ルーム・プレイ学習） | `horo_dist_decks`・`horo_changelog`・`horo_play_log`・`horo_rooms`・`horo_learn` | `horo_dist_*`・`horo_log_*`・`horo_play_*`・`horo_create_room`・`horo_join_room`・`horo_close_room`・`horo_learn_*`・`horo_save_times` | `…0019_horo_all` |
| 関数の権限の整理 | ― | ― | `…0005_explicit_grants`・`…0010_revoke_rls_auto_enable_execute`・`…0014_align_function_grants` |

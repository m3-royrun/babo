# リポジトリの地図

どこに何があるか、どの機能をどのファイルが担当しているかの一覧です。作業のルールは `CLAUDE.md`、安全対策は `SECURITY.md` を見てください。

## はじめに知っておくこと

React や Next.js は使わず、素の HTML・CSS・JavaScript を `build.mjs` でまとめています。よくある構成とは、次のように対応します。

| よくある構成 | このリポジトリでは |
| --- | --- |
| `src/components/` | なし。画面は `src/js/shared/`（バボカ）と、各ゲームの `game.js` が描く |
| `src/lib/supabase` | `src/js/boot/00-sb.js`（Supabase との通信はここに集めている） |
| APIルート | なし。Supabase の関数（`supabase/migrations/` の SQL）と Edge Function（`supabase/functions/`） |
| 環境変数 | `config/envs.json`（公開キーだけ。秘密の鍵は入れない） |

## フォルダ構成

```text
.
├── build.mjs               ビルド（dist/ に全アプリを作る）。各アプリの版の番号もここ。JavaScript の文法がまちがっていたら止まる
├── config/envs.json        本番・開発の Supabase の URL と公開キー
├── docs/REPO_MAP.md        このファイル
├── tools/                  cpu-train/：バボカのCPUの学習（説明は中の README.md）
├── .github/workflows/      deploy.yml：main と develop を GitHub Pages に置く
├── src/
│   ├── index.html          バボカの画面の土台（ユーザー用・管理者用で共通）
│   ├── sw.js               PWA のキャッシュ（全アプリで共通。管理者用の一部を除く）
│   ├── css/                バボカの見た目
│   ├── icons/              バボカのアイコン
│   ├── js/
│   │   ├── boot/           Supabase との通信・ログイン
│   │   ├── card/           カードゲーム（ホロビート・にじなな・オートリカ）の共通部分
│   │   ├── shared/         ユーザー用・管理者用で共通
│   │   ├── admin/          管理者用だけ
│   │   └── user/           ユーザー用だけ（管理者機能の空の呼び出し口）
│   ├── nyanko/             ドロボーにゃんこ
│   ├── nyanko-admin/       ドロボーにゃんこの管理者用
│   ├── rokkoku/            六刻の魔宴（オリジナルの2人用カードゲーム）
│   ├── debate/             こじつけ総選挙（1台を囲んで2〜8人で話すゲーム）
│   ├── home/               全体のホーム「ちゃむげーむ」（ユーザー用。`ui.js` は管理者用ホームと共用）
│   ├── admin-home/         管理者用ホーム
│   ├── horo/               ホロビートカードゲーム（ユーザー用・管理者用）
│   ├── niji/               にじなな（ユーザー用・管理者用）
│   ├── naruto/             ナルトカード（ユーザー用・管理者用）
│   └── auto/               オートリカ（ユーザー用・管理者用）
└── supabase/
    ├── migrations/         データベースの変更（SQL。番号順に当てる）
    └── functions/          Edge Function
```

main（本番）の中身は、develop をそのまま写したものです。見せたくないゲームは、管理者用ホームの公開スイッチで隠します。

`dist/` はビルドで作られるので、手で直しません（Git にも入りません）。

## アプリと元のファイル

| アプリ | 本番／開発の場所 | 元 | 通信 |
| --- | --- | --- | --- |
| **ホーム「ちゃむげーむ」** | `/`・`/dev/` | `src/home/`（`home.js`・`home.css`） | ログインだけ |
| **管理者用ホーム** | `/admin/`・`/dev/admin/` | `src/admin-home/`（公開スイッチ・アカウント・全部のゲームの更新履歴とログもここ） | Supabase |
| バボカ（ユーザー用） | `/app/`・`/dev/app/` | `src/index.html`、`src/js/`、`src/css/` | Supabase |
| バボカ（管理者用） | `/admin/app/`・`/dev/admin/app/` | 同上＋`src/js/admin/` | Supabase |
| ドロボーにゃんこ | `/nyanko/`・`/dev/nyanko/` | `src/nyanko/` | Supabase |
| にゃんこ管理者用 | `/nyanko-admin/`・`/dev/nyanko-admin/` | `src/nyanko-admin/` | Supabase |
| 六刻の魔宴 | `/rokkoku/`・`/dev/rokkoku/` | `src/rokkoku/`（`game.js` ゲーム全部とBGM ／ `fx.js` カードごとの演出と効果音 ／ `index.html` 画面の土台と見た目 ／ `app.js` ログインとのつなぎ ／ `rokkoku.css` ログイン画面の色 ／ `img/` カードの絵） | ログインだけ（記録は端末の中） |
| こじつけ総選挙 | `/debate/`・`/dev/debate/` | `src/debate/`（`game.js` 進み方と数え方 ／ `data.js` 単語とテーマ ／ `app.js` 画面・音・顔の絵 ／ `debate.css` 見た目） |
| ホロビート（ユーザー用） | `/horo/`・`/dev/horo/` | `src/horo/` | Supabase |
| ホロビート（管理者用） | `/admin/horo/`・`/dev/admin/horo/` | 同上 | Supabase |
| にじなな（ユーザー用） | `/niji/`・`/dev/niji/` | `src/niji/` | Supabase |
| にじなな（管理者用） | `/admin/niji/`・`/dev/admin/niji/` | 同上 | Supabase |
| ナルトカード（ユーザー用） | `/naruto/`・`/dev/naruto/` | `src/naruto/`（ファイルの分け方は、にじななと同じ。効果コードは `js/engine.js`、仮ルールの数は `js/data.js` の `RULE`、CPUは `js/cpu.js`） | Supabase |
| ナルトカード（管理者用） | `/admin/naruto/`・`/dev/admin/naruto/` | 同上 | Supabase |
| オートリカ（ユーザー用） | `/autorica/`・`/dev/autorica/` | `src/auto/` | Supabase |
| オートリカ（管理者用） | `/admin/autorica/`・`/dev/admin/autorica/` | 同上 | Supabase |

## 全部のゲームで共用する部品

直す時は、まずここを見ます。1回直せば、使っているゲーム全部に効きます。

| 部品 | ファイル | 使うゲーム |
| --- | --- | --- |
| 上のタブ（アイコン）・設定の画面・ほかのアプリへの切り替え・管理者用のゲームのタブ | `shared/03c-nav.js`（見た目は `base.css` の `#nav`・`#apps`・`.setg`・`.setapps`） | 全部 |
| ルールの説明（「設定」の中。章ごとに1画面ずつ。`secs` の中の文字だけの行が、章のはじまり）。中身は各ゲームの `guide.js`（バボカは `user/91-guide.js`）の `GUIDE` | `shared/03e-guide.js`（見た目は `css/guide.css` の `#guide`） | 全部 |
| チュートリアル（「設定」の中）の吹き出し・照らす枠・指 | `shared/03f-coach.js`（`Coach`。見た目は `css/guide.css` の `#tut`） | 全部 |
| チュートリアルの進行。台本は各ゲームの `tutor.js` の `TUTOR` | `card/d-tutor.js`（`Tutor`。入れるゲームは `build.mjs` の `withTutor`） | ほろ・にじ |
| 同（台本も進行も同じファイル） | `auto/js/tutor.js`／`user/92-tutor.js`（使うカードは `tutCast` がマスタから探す） | おと／ばぼ |
| 公開スイッチと「調整中」の画面 | `boot/00-auth.js`（`loadClosed`・`shownApps`・`showClosed`・`closedTick`）・`admin-home/admin-home.js`（`drawAccess`・`limitDlg`。切り替えと、限定公開で入れる人を選ぶ画面） | 全部とホーム |
| 画面の土台（HTML）・見た目の同じところ | `src/html/deck-game.html`・`src/css/deck-game.css`（言葉は `build.mjs` の `GAMES` の `page`） | ほろ・にじ |
| ログイン（全部のゲームで共通の控え）・ログアウト・上のユーザー名 | `boot/00-sb.js`（`C.ses`・`C.old`）・`boot/00-auth.js`（`renderWho`・`logoutDlg`） | 全部とホーム |
| オンライン対戦の通信・ルームを作る／入る画面・決着のあとの「もう一度対戦」（`onAgainH`）・ルームにいる間の移動を止める（`roomStop`） | `shared/16h-room.js`（`RT`・`onlineSetup`） | 全部 |
| 持っている枚数（詳細の−／＋・カードリストの数字・絞り込み・デッキ画面の札 `tag` と切り替え `#down`。デッキ画像に出すのは `shared/05c-deck-image.js` の `ownTag`）。ユーザー用だけ | `shared/16p-own.js` | 全部 |
| プロフィール画像（切り抜き・保存・丸い表示） | `shared/16o-avatar.js` | `0034_profile_images` |
| フレンド（一覧・オンライン状態・対戦に誘う・デッキを送る・対戦した回数・並べ替え・お気に入り）。ユーザー用だけ | `shared/16n-friend.js` | `0033_friends`・`0035_friend_favs`・`0036_friend_counts`・`0037_friend_rematch`・`…0047_friend_test`（テスト用のアカウントを一覧に出さない） |
| スマホへの通知（対戦の誘い。ユーザー用だけ） | `shared/16u-push.js`（画面・はじめる・止める）・`src/push/sw.js`（受け取って出す） | `0040_push`・`0041_push_mute`・Edge Function `push`（送る） |
| オンライン対戦の「あなたの番／相手の番」の帯と「〇〇が1手戻った」の表示（時間制限はない） | `shared/16i-clock.js`（見た目は `game.css` の `.tclk`・`#undocut`） | 全部 |
| プレイ履歴 | `shared/16g-playhist.js` | 全部 |
| 対戦の派手な演出のしくみ（時間・場所・かけらの動き・決着。`KEEP` … 消えきる前に次へ進む割合） | `shared/16k-fx.js`（`Fx`。見た目の共通部分は `css/fx.css`）。**絵はゲームごと**：ばぼ＝バレー（`shared/14b-fx.js`・`css/fx-ball.css`）、ほろ＝和風（`horo/js/fx.js`・`horo.css`）、にじ＝虹とクリスタル（`niji/js/fx.js`・`niji.css`）。いつ出すかは各 `cutin.js` の `CUTFX`（ばぼは `FXK`） | ばぼ・ほろ・にじ |
| 対戦のBGMと効果音のしくみ（鳴らす・止める・大きさ・BGMの1周分を作る） | `shared/16m-snd.js`（`Snd`。音声ファイルは使わず、全部計算で作る）。**曲と音はゲームごと**：ばぼ＝`shared/14d-snd.js`（`sndFx`。BGMは2曲で、対戦ごとにランダム）、ほろ・にじ・おと＝各 `js/snd.js`。大きさのつまみは「設定」、入れる・切るは対戦の準備とメニュー。管理者用では鳴らさない。ほかのアプリの音楽を止めない決まり（iPhone）は、全アプリ共通で `build.mjs` の `AMBIENT` | ばぼ・ほろ・にじ・おと |
| 対戦の準備の「演出を表示しない」と、演出速度のバー（1.0〜2.0倍）、画面をタップして演出を飛ばす | `shared/16l-nofx.js`（`NOFX.on()`・`SPD`。端末の中だけに控える。1人用のゲームのバーは、それぞれの設定の中にある。演出の間の待ちは `FXSKIP.wait` を使う） | 全部 |
| CPU戦の「CPUの強さ」（普通・強い。勝ち抜きバトルはいつも強い） | `shared/16t-cpulv.js`（`CPULV`。端末の中だけに控える）。試合には `lv`（`n`＝普通）で残り、バボカは `13-cpu.js` の `cpuW`、カードゲームは `card/c-play.js` の `cpuAnswer`、六刻の魔宴は `game.js` の `cfg.lv` が見る |
| 対戦の画面のタブ（ソロ・マルチ・履歴）と「勝ち抜きバトル」（エンドレス・休憩・過去の成績） | `shared/16j-gaunt.js`（試合の中身は「自分 vs CPU」と同じで、状態は `G.gt`。始めるのは各ゲームの `startFrom` の最後の引数） | 全部 |
| マスタと画像の受け取りの同じ部分（中身の確かめ `sha256Hex`・`getImgBlob`、4つずつ進める `by4`、状態の表示 `setMS`・`mbarHTML`、描き直し `rerender`） | `shared/02b-master-common.js` | 全部 |
| マスタの受け取り・画像のキャッシュ（端末への置き方がちがうので、ばぼとは分けたまま。そろえると、みんなの端末の画像と管理者の下書きを作り直すことになる） | `card/c-base.js`（ばぼは `shared/02-data.js`） | ほろ・にじ・おと |
| アカウントへの自動保存（いつ・どこへ送るか＝`sync`・`saveSoon`・`SYNC`） | `shared/16q-sync.js`（ユーザー用。カードゲームは管理者用にも入る） | 全部 |
| 自動保存の中身と、端末どうしの合わせ方（`packAll`・`mergeIn`・`markDead`・`recPut`・`ownerCheck`）・バックアップの画面（`syncDlg`） | `shared/16r-merge.js`（オートリカは `auto/js/base.js`・`ui.js`） | ばぼ・ほろ・にじ |
| オンライン対戦の土台（`makeOnline`。ルームの出入り・つなぎ直し・相手の見はり・開き直した時に戻る・もう一度対戦・「1手戻る」の約束） | `shared/16v-online-core.js` | 全部 |
| オンライン対戦の盤面の送り方・選ぶ場面・1手戻る（ゲームごとの部分は各 `online.js` の `ONG`） | `card/c-online.js`（ばぼは `shared/16c-online.js`） | ほろ・にじ・おと |
| 対戦の準備の同じ部分（`RANDOM`・`modeNow`・デッキの欄 `drawDecks`・`pickDeck`・名前の欄 `drawName`・`drawResume`） | `shared/07b-setup-common.js` | 全部（デッキの欄は、ばぼ・ほろ・にじ） |
| 対戦画面の同じ部分（メニューの下のボタン `menuBtns`・`menuOn`、画面切り替え `switchCard`、決着 `winCard`、対戦終了 `endedH`、手札を収める `fitRow`） | `shared/16w-match-ui.js` | 全部 |
| カードリストの本体（`renderCardList`・`cardTile`）。絞り込みと絵がない時の見せ方は `CLV`（ばぼは `shared/19-cardlist.js`、ほろ・にじは `card/d-cardlist.js`） | `shared/19b-cardlist-common.js` | ばぼ・ほろ・にじ |
| プレイ学習の送信（ためておく・送り直す `learnAdd`・`learnFlush`）。送り先は `LEARN_OUT`（ばぼは `shared/18-learn-rec.js`、ほろ・にじは `card/d-learn.js`） | `shared/18b-learn-send.js` | ばぼ・ほろ・にじ |
| 管理者用：タブの切り替え（`ATABS`・`adminDraw`）・画像を1つ送る（`upOnce`） | `admin/04a-admin-common.js` | 全部 |
| 対戦の準備の同じ部分（`OPT`・`namePh`）・決着と投了（`finish`・`resign`）・対戦記録に残す（`keepRec`）・場所の中のカードの一覧（`zoneList`） | `card/c-play.js` | ほろ・にじ・おと |
| 管理者用：下書きの保存・公開の流れ（`pubRun`・`upImg`・`putMaster`）・画像を小さくする（`shrinkImg`） | `card/c-admin.js` | ほろ・にじ・おと |
| アプリに戻った時・通信が戻った時に呼ぶ（`whenBack`） | `shared/01-core.js` | 全部 |
| 対戦モード・一手戻す・ログ・メニュー・画面切り替え・長押しで詳細・ボタンの動き（`GACT`）／起動 | `card/c-play.js`／`card/c-main.js` | ほろ・にじ・おと |
| CPUの先読み（オートリカ・ホロビート。候補の手ごとに、盤面を写し（エンジンの `fork`・`resume`・`pt`）、見えていないカードを配り直して試す） | `card/c-look.js`（ゲームごとの部分は `cpu.js` の `Cpu.look`）・`card/c-play.js` の `cpuAnswer` | ほろ・にじ・おと |
| CPUの先読み・ホロビートとにじなな（コストの払い方・対象・順番もふくめて、自分のターンの手順をまるごと試す） | `card/c-tree.js`（ゲームごとの部分は `cpu.js` の `Cpu.look`。同じターンの続きの手は、前に考えた分を引きつぐ）。選ぶ場面の写しは `card/d-play.js` の `ask` が控える。待たないエンジン（`GameS`）は `build.mjs` の `twinJs` が `engine.js` から作る |
| CPUの見きわめ（数ターン先で止めた盤面が、勝ちそうかを出す） | 計算は `card/c-look.js` の `netGuess`、入れる数は各ゲームの `cpu.js` の `Cpu.look.feat`、覚えた値は各ゲームの `net.js`（手で直さない。`feat` を変えたら `tools/cpu-train/card/` で学習し直す） | ほろ・にじ。にじななは `card/c-tree.js` の `treeGuess`（入れる数は `feat`・`road`・`zones`、値は `net.js` の `NETT`。`feat`・`road`・`zones`・`IX` を変えたら学習し直す） |
| CPUの手の選び方（先読みの答えを覚えた小さな計算） | 各ゲームの `cpu.js` の `pfeat`（入れる数）と `PN`（覚えた値。手で直さない。作り方は `tools/cpu-train/card/README.md`） | ホロビート・にじなな |
| お知らせ（`toast`）・ダイアログ／配列をまぜる（`shuffle`）・対戦モードの名前（`MODE_NAME`） | `shared/03b-dialog.js`／`shared/01-core.js` | 全部とホーム |
| デッキ画面の本体（一覧・編集・保存・並べ方・デッキ画像の書き出し） | `shared/05b-deck-common.js`。ゲームごとの決まりと言葉は `DV`（ばぼは `shared/05-deck.js`、ほろ・にじは `card/d-deck.js` と各ゲームの `deck.js` の `DG`） | ばぼ・ほろ・にじ |
| デッキの保存・カードリスト・対戦の準備・バックアップの画面 | `card/d-base.js`・`d-cardlist.js`・`d-play.js`・`d-ui.js` | ほろ・にじ |
| カードの管理（番号＋レアリティで1枚ずつ。ID は「番号」か「番号_レアリティ」） | `card/d-base.js` の `splitRar`・`buildDB`・`sibs`・`oneNo`、`card/d-engine.js` の `noOf`・`sameNo` | ほろ・にじ |
| 対戦エンジンの土台（選択・シャッフル・ログ） | `card/d-engine.js` の `GameBase` | ほろ・にじ |
| 種から作る乱数（`rng`。1手戻す・再開・先読み・自己テスト） | `shared/01b-rand.js` | 対戦ゲーム全部 |
| CPUの手の選び方の計算（`pnBest`） | `card/d-engine.js` | ほろ・にじ |
| カードを選ぶ大きな画面（`pickBox`）・置く順番を番号をつけて1回で決める画面（`orderBox`。エンジンの `ask` に `ord` を付けた場面）・カードを並べて見せる（`cardsH`） | `card/d-play.js` | ほろ・にじ |
| 公式カードを集めるブックマークレットの共通部分（`bmKit`・`bmMake`） | `card/d-import.js` | ほろ・にじの管理者用 |
| 「マスタに公開」の箱（`pubBox`） | `card/c-admin.js` | ほろ・にじ・おとの管理者用 |
| カードゲーム3つで同じ見た目 | `css/card.css`（ほろ・にじだけなら `css/deck-game.css`） | ほろ・にじ・おと |
| 公式カードの取り込み（確認 → 下書き） | `card/d-import.js`（ゲームごとは `import.js` のブックマークレット・`fromOfficial`・`IMP`） | ほろ・にじ |
| カードの編集画面 | `card/d-admin.js` の `editCard`（ゲームごとの項目は `admin.js` の `AD`） | ほろ・にじ |
| デッキ画像 | `shared/05c-deck-image.js`（色と内訳は各ゲームの `DIMG`。にじのチャンネルのように、デッキと別に出すカードは `DV.side`、色ごとの枚数は `tally`） | ばぼ・ほろ・にじ |
| デッキ一覧の「まとめて編集」（何個か選んで、画像を保存・削除） | `shared/05d-deck-many.js`（`Many`。消すのは `05b` の `dropDecks`、画像は `deckImageBlob`） | ばぼ・ほろ・にじ |
| オンライン対戦の盤面の確認（共通部分） | `card/c-online.js` の `onInt`・`onArr`・`onHead`・`onBack` | ほろ・にじ・おと |
| オンライン対戦のデッキの部分・届いたカードの確かめ（`onCard`・`reqCard`）・プレイ学習の送信 | `card/d-online.js`・`d-learn.js` | ほろ・にじ |
| 対戦画面の本体（`startGame`・`renderGame`・決着・手札を光らせる `markHand`・選ぶ画面を手札によけて出す `placePk`・選ぶ画面の外わく `pkOpen`・操作欄の共通部分 `actTop`・手札がかくれた時の「盤面を見る」`addFold`・ドラッグ・タップ・カットインの外わく `cutBand`・場所の一覧 `zoneBox`・プレイ履歴に出す値 `playInfo`）。ゲームごとの値と動きは各 `play.js` の `PL` | `card/d-play.js` | ほろ・にじ |
| カード裏面（デッキ・手札の裏・セット・ハートなどの絵） | 管理者用で選ぶ画面：`admin/25-back.js`／あてる：`shared/03-ui-common.js` の `applyBack`／見た目：`game.css` の `.hasback`。マスタの `back` に画像の名前を入れる（ばぼは `02-data.js` の `syncBack`、ほかは `c-base.js` の `backKey`）。にじななは、カラーカード用の2つ目（`back2`・`.hasback2`・`--cbk2`。`build.mjs` の `GAMES` の `back2`、見た目は `niji.css`）もある | 全部 |
| 舞台の絵（オートリカの「狂 ↔ 煌」のゲージの背景） | 管理者用で選ぶ画面：`auto/js/admin.js` の `drawBoard`／あてる：`auto/js/play.js` の `midH`・`auto.css` の `.trk.bd`。マスタの `board` に画像の名前を入れる | おと |
| カードの絞り込み・並べ替えの画面（項目はアコーディオン。開いた項目は `flt.open`）。項目は各 `filter.js` | `card/d-filter.js` | ほろ・にじ |
| 管理者用：カード一覧・取り込み／書き出し・引っ越し・点検・自己テスト・プレイ学習の一覧・下書きと公開。ゲームごとの値は各 `admin.js` の `AD` | `card/d-admin.js`・`d-publish.js` | ほろ・にじ |

- `card/` の名前：`c-` は3ゲーム（ほろ・にじ・おと）の共通、`d-` はデッキを組む2ゲーム（ほろ・にじ）の共通。表・関数の名前は `CFG.game`（horo・niji・autorica）から作る
- 各ゲームのフォルダ（`src/horo/js/` など）に残っているのは、そのゲームだけの部分。下の表のファイル名のうち、`publish.js`・`cardlist.js`（オートリカ以外）・`learn.js`・`main.js` は、まるごと `card/` に移した
- ゲームごとの設定（名前・色・本番に出すか・言葉の置きかえ）は、`build.mjs` の `GAMES` の表

## バボカ（`src/js/`）

| 機能 | 担当ファイル |
| --- | --- |
| Supabase との通信・アプリ本体の自動更新（`keepFresh`。全部のアプリ） | `boot/00-sb.js` |
| ログイン | `boot/00-auth.js` |
| 共通の小道具（`esc`、長い一覧の続きを自動で出す `endless` など） | `shared/01-core.js` |
| ログのカード名（水色・タップでカード） | 控える：`shared/01-core.js` の `cn`・`cnLinks`（カードゲームは `card/d-engine.js`・`auto/js/engine.js` の `nm`）／出す：`shared/03-ui-common.js` の `logTx` |
| ドロップエリア・墓地などの並べ方 | `shared/03-ui-common.js` の `zoneOrd`（ばぼ：`14-render.js` の `zoneDlg`、カードゲーム：`card/d-play.js` の `zoneBox`、オートリカ：`auto/js/play.js`） |
| カードのデータ・マスタのキャッシュ | `shared/02-data.js` |
| カード表示の部品・タブの切替 | `shared/03-ui-common.js` |
| ダイアログ（カードの詳細を画面1枚に収めるのは `fitCard`） | `shared/03b-dialog.js` |
| デッキの決まり・絞り込み・役割ラベル（バボカだけの部分） | `shared/05-deck.js`（`deckCheck`・`deckFilter`・`DV`。枚数は `DECK_N`）・デッキ画像は `shared/05c-deck-image.js` |
| デッキ画面の本体（ホロビート・にじななと共用） | `shared/05b-deck-common.js`（`renderDecks`・`renderDeckList`・`deckTabHTML`・`tileDlg`・`saveDraft`・`showDeckImage` など） |
| 一覧の並べ替え（つかんで動かす。ホロビートと共用） | `shared/05a-sortable.js`（`makeSortable`。見た目は `deck.css` の `.sorting`） |
| カードリスト（絞り込み。本体は `19b-cardlist-common.js`） | `shared/19-cardlist.js` |
| 対戦記録（「登録」と「閲覧」。絞り込みは `REC_F`・`REC_G`、まとめ方は `AGG`、登録の入力候補は `recSuggest`） | `shared/06-records.js` |
| 対戦の準備（対戦モードの表と始め方。同じ部分は `07b-setup-common.js`） | `shared/07-setup.js` |
| ゲームの進行・一手戻す | `shared/08-engine.js` |
| スキル | `shared/09-skill-base.js`（読み取り）・`10-skill-run.js`（条件・コスト）・`11-skill-effects.js`（効果）・`12-skill-trigger.js`（発動・誘発） |
| CPU の判断 | `shared/13-cpu.js`（ふだんの考え方・裏で進める部品）・`13b-cpu-deep.js`（候補の手・学習した判断・先読み）・`13d-cpu-val.js`（試合に勝てそうかの見きわめ。先読みを4ターン先で止めて比べる）・`13c-cpu-net.js`・`13e-cpu-valnet.js`（学習した値。手で直さない） |
| 対戦の演出（登場・サーブ・アタック・ジャッジ・「LOST！」・決着） | `shared/14b-fx.js`（バレーの絵 `VB`・`playFx`・`FXK`・`lostFlash`。同じカードの大写しは1試合に1回。特別なカード（S・SPのイベント、頂・頂Pのスキル）は `VB.rare`＝対象は `rareOf`、出すのは `rareFx`。**カードごとの専用の演出**は `shared/14c-fx-cards.js`（`CARDFX`。番号の表 `SCENE`）と `css/fx-card.css`。先読みと自己テストの間は出さない） |
| 対戦画面 | `shared/14-render.js`（描画。手札が変わった時の描きなおし＝`handSoon`・光らせる＝`markHand`・選ぶ画面を手札によけて出す＝`placePick`）・`15-input.js`（操作） |
| サーバーへのバックアップ（管理者用のボタン。ユーザー用の自動保存は `16q-sync.js`・`16r-merge.js`） | `shared/16a-backup.js` |
| 端末データの書き出し・読み込み | `shared/16b-localdata.js`（管理者用だけに入る） |
| オンライン対戦（盤面の送り方・子の手。土台は `16v-online-core.js`） | `shared/16c-online.js` |
| オンライン対戦の「デッキ確定」（デッキ・名前・モードの固定。ホロビートと共用） | `shared/16b-deck-lock.js`（`deckLock`。見た目は `records.css` の `.sdlock`） |
| 配布デッキ | `shared/16d-dist.js`（受け取るかどうかを1つずつ選ぶ）・`admin/22-dist.js`（配布） |
| 更新履歴 | `shared/16e-changelog.js`（表示）・`src/admin-home/changelog.js`（管理。管理者用ホームで全部のゲームをまとめて）・`admin/23-changelog.js`（自動の下書き） |
| プレイ履歴（対戦の「履歴」のタブ。自動でこの端末に残る。4つのゲームで共用） | `shared/16g-playhist.js`（並べ替え `PLH_SORT`・絞り込み `PLH_FLT`・削除 `plhDelete`）。スコアなどゲームごとの値は `playInfo`・`PLH_UNIT`（バボカは `07-setup.js`、ほかは各ゲームの `play.js`） |
| 対戦のログ | `shared/16f-playlog.js`（送信）・`admin/24-playlog.js`（閲覧。まとめ方は `PLOG_BY`＝名前・アプリ・モード・名前×アプリ、しぼりこみは `plogF`。管理者用ホームの「ログ」では全部のゲームをまとめて出す。使ったデッキ・スコア・1試合の内容は、プレイ学習の記録とつないで出す＝`plogJoin`。オンライン対戦とオートリカは記録がないので出ない） |
| 六刻の魔宴のログと成績 | `shared/16s-sololog.js`（送信）・`admin/24-playlog.js`（ログの閲覧）・`src/admin-home/records.js`（成績。ゲームのタイルから開く） |
| プレイ学習（1試合のまとめだけ。1手ごとの記録はやめた） | `shared/18-learn-rec.js`（記録）・`18b-learn-send.js`（送信）・`admin/18-learn.js`（閲覧） |
| 起動 | `shared/17-main.js` |
| カード管理・点検 | `admin/04-admin.js` |
| 自己テスト | `admin/16-selftest.js` |
| マスタの公開 | `admin/20-publish.js` |
| アカウント管理（全部のゲームで共通） | `src/admin-home/users.js`（管理者用ホームの中） |
| 管理者機能の空の呼び出し口 | `user/90-stubs.js` |

見た目は `src/css/` にあります：`base`（色・土台）・`game`（対戦）・`deck`（デッキ）・`records`（対戦記録）・`dialog`（ダイアログ）・`admin`（管理者用）・`auth`（ログイン）・`utils`（小物）・`chic`（ななめの切り口・光・かけらの飾り。対戦ゲーム全部に効く）・`fx`（演出の共通部分）・`fx-ball`（バボカの演出）・`dev`（開発用だけに入る、しましまの枠と札）。

## ドロボーにゃんこ

| 機能 | 担当ファイル |
| --- | --- |
| ゲーム本体 | `src/nyanko/game.js`・`src/nyanko/index.html` |
| ログイン・セーブ・ログの送信 | `src/nyanko/cloud.js`（通信は `src/js/boot/00-sb.js` を共用） |
| 管理者用（ユーザー・コイン・ログ・ガチャの金額） | `src/nyanko-admin/admin.js`・`src/nyanko-admin/index.html` |

## ホロビート（`src/horo/`）

ホロビートカードゲームの対戦シミュレーター。見た目（`src/css/` 全部）と、カードゲームの中身によらない部分は、**バボカのファイルをそのまま使います**。どのアプリに何を入れるかは `build.mjs` の `DECK_GAME_JS`、表・関数の名前や言葉の置きかえは `GAMES` の `swap`（置きかえる文字が見つからないとビルドが止まる）。

- 共用：`00-sb`・`00-auth`・`01-core`・`03-ui-common`・`03b-dialog`・`05a-sortable`・`05b-deck-common`・`06-records`・`16b-deck-lock`・`16a-backup`・`16d-dist`・`16e-changelog`・`16f-playlog`・`16g-playhist`、管理者用は `22-dist`・`23-changelog`・`24-playlog`。**ここを直すと、ホロビートにも効きます**（逆に、ホロビートだけの都合でここを直さない）
- 色は `horo.css` の先頭で変数を上書き、書体は `buildGame` で置きかえ（配置だけがバボカと同じ）
- カードの効果の文：マスタの `tx`（公式の文）を `base.js` の `buildDB` が `text` に入れる。無ければ効果コードの要約（`sum` の印つき）
- 共用ファイルが使う名前（`DB`・`card`・`DECKS`・`saveDecks`・`IMG`・`rerender` など）は `base.js`、同じ名前の関数の置きかえ（`cardInfo`・`renderWho`・`backupDlg`）は `ui.js`

| 機能 | 担当ファイル（`src/horo/js/`） | 入るアプリ |
| --- | --- | --- |
| 種族の表・カード1行の読み書き | `data.js` | 両方 |
| ルール・進行・効果コード | `engine.js`（書き方の表は `TIMING`・`CONDN`・`STATN`・`ACTN`） | 両方 |
| CPU の判断 | `cpu.js`（点の付け方 `W` は自己対戦で決めた値。ルールや効果を変えたら、前の版と対戦させて強さを確かめる） | 両方 |
| マスタの受け取り・画像のキャッシュ・デッキの保存・アカウントへの自動保存・はじめのデッキ（1回だけ追加）・前の版からの引っ越し | `base.js`（`initMaster`・`loadImgs`・`addStarters`。保存は `shared/16q-sync.js`・`16r-merge.js`） | 両方 |
| カードの絞り込み・並べ替え | `filter.js`（項目は `FROWS`、並べ替えは `FSORT`） | 両方 |
| デッキの編集・デッキ画像 | `deck.js`（`deckCheck`・`canAdd`）・画面は `shared/05b-deck-common.js`（値は `card/d-deck.js`）・並べ替えは `shared/05a-sortable.js` | 両方 |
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
| 画面の本体（一覧・編集・並び順・保存・並べ替え） | `shared/05b-deck-common.js`・`05a-sortable.js`（1回直せば全部に効く） |
| 枚数の決まり・カードの見せ方 | バボカは `shared/05-deck.js`、ほかは各ゲームの `deck.js` |
| 配置・大きさ・影 | `src/css/deck.css`（両方に効く。ホロビートの色だけは `horo.css`） |

共用ファイルを足す時は、`build.mjs` の `JS`（バボカ）と `DECK_GAME_JS`（ホロビート）の両方に、使う側より前の順で書きます。

## オートリカ（`src/auto/`）

カードゲーム「autorica（オートリカ）」の対戦シミュレーター。共通の山札で遊ぶゲームなので、デッキの機能はありません。見た目（`src/css/` 全部・色・書体）はバボカと同じで、盤面だけ `auto.css` で足しています。

- 共用：`00-sb`・`00-auth`・`01-core`・`03-ui-common`・`03b-dialog`・`06-records`・`16a-backup`・`16e-changelog`・`16f-playlog`・`16g-playhist`、管理者用は `23-changelog`・`24-playlog`（`build.mjs` の `AUTO_JS`・`GAMES` の `swap`）。**ここを直すと、オートリカにも効きます**
- カードの中身（名前・数値・効果コード）と画像はリポジトリに入れない。一覧は `autorica_master` 表、画像は `master` 置き場の `autorica/img/`
- 共用ファイルの `DECKS` には「機士の一覧」を入れている（対戦記録の「自分の機士」になる）
- 公式の表記は「騎士」ではなく「機士」

| 機能 | 担当ファイル（`src/auto/js/`） | 入るアプリ |
| --- | --- | --- |
| カード1枚の形・効果コードの表・説明文 | `data.js`（`CONDS`・`ACTS`・`AWAKE`・`cardErr`・`descFx`） | 両方 |
| ルール・進行（役の判定・共鳴召喚・ゆらぎ・覚醒） | `engine.js`（`roles`・`run`・`place`・`awaken`・`play`） | 両方 |
| CPU の判断 | `cpu.js`（点の付け方 `W` は自己対戦で決めた値。ルールや効果を変えたら、前の版と対戦させて強さを確かめる） | 両方 |
| マスタ・画像のキャッシュ・対戦記録の自動保存 | `base.js` | 両方 |
| 機士・オートリカ一覧 | `cardlist.js` | 両方（管理者用は1行の見せ方だけ） |
| 対戦の準備・盤面・操作・1手戻す・決着 | `play.js` | ユーザー用 |
| オンライン対戦 | `online.js` | ユーザー用 |
| カードの編集・公開・引っ越し・点検・自己テスト | `admin.js` | 管理者用 |
| カードの見せ方・共用の関数の置きかえ | `ui.js`（いちばん後ろのほうで読む） | 両方 |
| 起動 | `main.js` | 両方 |

効果の種類を足す時に触る場所：`data.js` の `ACTS`・`SHORT`、`engine.js` の `can()`・`run()`、`cpu.js` の `W`。

## にじなな（`src/niji/`）

カードゲーム「NIJISANJI 7 Colors Card Game（にじなな）」の対戦シミュレーター。ファイルの分け方・共用ファイルの使い方は**ホロビートと同じ**（`build.mjs` の `DECK_GAME_JS`・`GAMES` の `swap`・`buildGame`）。共用ファイルを直すと、にじななにも効きます。

| 機能 | 担当ファイル（`src/niji/js/`） | 入るアプリ |
| --- | --- | --- |
| クラス・色の表、カード1行の読み書き、限定の判定 | `data.js`（`CLSN`・`COLN`・`CARD_KEYS`・`limOk`） | 両方 |
| ルール・進行・効果コード・手動で動かす | `engine.js`（表は `TIMING`・`FILT`・`CONDN`・`STATN`・`ACTN`。`step`・`respond`・`hitColor`・`manual`・`turn1`） | 両方 |
| CPU の判断 | `cpu.js` | 両方 |
| マスタ・画像・デッキの保存 | `base.js` | 両方 |
| 絞り込み・並べ替え | `filter.js` | 両方 |
| デッキの編集・構築条件・デッキ画像 | `deck.js`（`deckCheck`・`fits`・`canAdd`） | 両方 |
| カードリスト・カードの見せ方 | `cardlist.js`・`ui.js`（`cardInfo`・`cardH`・`dots`） | 両方 |
| 盤面 | `board.js`（`boardH`・`linesH`） | ユーザー用 |
| 大きな表示（ターン・バトル・カラーコール・レベル5以上の登場・チャンネル／ステージの効果・トリガー・ライバーの効果で光る） | `cutin.js` | ユーザー用 |
| 対戦の準備・操作・1手戻す・決着 | `play.js` | ユーザー用 |
| オンライン対戦・プレイ学習の送信 | `online.js`・`learn.js` | ユーザー用 |
| 下書き・公開 | `publish.js` | 管理者用 |
| カード編集・点検・自己テスト・プレイ学習の一覧 | `admin.js` | 管理者用 |
| ブックマークレット・効果文の変換・取り込み | `import.js`（`njBookmarklet`・`text2fx`・`planImport`） | 管理者用 |

タイミングの後ろの「!」はターン1回、「!!」は「しない」を選んだ時に使ったことにしないターン1回。新しい版が届いたら、対戦・デッキ編集の外で自動で開き直す（`card/c-main.js`。カードゲーム共通）。

効果の種類を足す時に触る場所：`engine.js` の表と `cond()`・`step()`、`import.js` の `text2fx`、必要なら `cpu.js`。

## サーバー側（`supabase/`）

`functions/admin-users/index.ts` はアカウントの発行・停止・削除をする Edge Function です。表は直接さわらせず、下の関数を通します。

| 機能 | 表 | 関数 | SQL（`migrations/`） |
| --- | --- | --- | --- |
| メンバー・権限・マスタ | `profiles`・`master_meta` | `is_member`・`is_admin`・`bump_master` | `…0001_init`・`…0002_private_helpers` |
| 招待なしの登録を止める | `signup_tickets` | `block_uninvited_signup` | `…0003_block_signup`・`…0004_signup_tickets` |
| バックアップ・表示名 | `backups` | `save_backup`・`load_backup`・`backup_info`・`backup_times`・`set_display_name` | `…0006_backups_and_names`・`…0017_backup_times` |
| オンライン対戦 | `rooms` | `create_room`・`join_room`・`close_room` | `…0007_online_rooms` |
| 配布デッキ | `dist_decks` | `dist_add`・`dist_all`・`dist_set`・`dist_del` | `…0008_dist_decks_and_learn`・`…0009_dist_learn_rpc` |
| プレイ学習 | `learn_moves`・`learn_games` | `learn_put`・`learn_del`・`learn_games_all`・`learn_moves_page`・`learn_purge` | `…0008`・`…0009`・`…0011_learn_put_limits`・`…0023_learn_trim`（古いものから自動で消す） |
| 更新履歴 | `changelog` | `log_add`・`log_all`・`log_set`・`log_del` | `…0012_changelog` |
| 対戦のログ | `play_log` | `play_start`・`play_end`・`play_stats`・`play_recent` | `…0013_play_log`・`…0030_play_log_endless`（モードに「エンドレス」を足す。全部のゲーム） |
| にゃんこのセーブ | `nyanko_saves` | `nyanko_save`・`nyanko_load` | `…0015_nyanko_saves` |
| にゃんこの管理 | `nyanko_config`・`nyanko_log`・`nyanko_grants` | `nyanko_config_*`・`nyanko_log_*`・`nyanko_grant*`・`nyanko_claim`・`nyanko_stats`・`nyanko_admin_users` | `…0016_nyanko_admin` |
| 六刻の魔宴のログ | `rokkoku_play_log` | `○○_play_start`・`○○_play_end`・`○○_play_stats`・`○○_play_recent` | `…0039_solo_play_log` |
| ホロビート（カードの一覧・公開の控え・デッキと記録） | `horo_master`・`horo_master_history`・`horo_saves` | `horo_master_get`・`horo_master_put`・`horo_save`・`horo_load` | `…0018_horo` |
| ホロビート（配布デッキ・更新履歴・対戦のログ・ルーム・プレイ学習） | `horo_dist_decks`・`horo_changelog`・`horo_play_log`・`horo_rooms`・`horo_learn` | `horo_dist_*`・`horo_log_*`・`horo_play_*`・`horo_create_room`・`horo_join_room`・`horo_close_room`・`horo_learn_*`・`horo_save_times` | `…0019_horo_all` |
| オートリカ | `autorica_master`・`autorica_master_history`・`autorica_saves`・`autorica_changelog`・`autorica_play_log`・`autorica_rooms` | `autorica_master_*`・`autorica_save`・`autorica_load`・`autorica_save_times`・`autorica_log_*`・`autorica_play_*`・`autorica_create_room`・`autorica_join_room`・`autorica_close_room` | `…0020_autorica` |
| にじなな | `niji_master`・`niji_master_history`・`niji_saves`・`niji_dist_decks`・`niji_changelog`・`niji_play_log`・`niji_rooms`・`niji_learn` | ホロビートの `horo_*` と同じ役割の `niji_*` | `…0021_niji` |
| ゲームごとの公開のしかた（公開中・非公開・限定公開。非公開と限定公開には「ゲームを隠す」もある） | `app_access`・`app_access_users`（限定公開で入れる人） | `app_access_get`・`app_access_all`・`app_access_put`・`app_access_set`（前の版用） | `20261223000022_app_access`・`20261223000025_app_access_limited`・`20261225000028_app_access_hidden`・`20261225000029_app_access_closed_hidden` |
| 新しいカードを足す入口（Edge Function `card-import`。合言葉は1回だけ） | `private.card_tickets` | `card_ticket_game`・`card_app_meta`・`card_ticket_commit`・`card_ticket_commit_app`（どれも service_role だけ） | `…0046_card_import` |
| 関数の権限の整理 | ― | ― | `…0005_explicit_grants`・`…0010_revoke_rls_auto_enable_execute`・`…0014_align_function_grants` |

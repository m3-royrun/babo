# ばぼるーむ — バボカ!!BREAK 対戦シミュレーター（招待制）

ファンメイドの非公式ツールです。株式会社タカラトミーおよび公式とは関係ありません。

## アプリの一覧

### ホーム「ちゃむげーむ」

全部のゲームの入口です。**友達には、このURLとID・パスワードを渡せばOK**。ここで1回ログインすると、どのゲームもそのまま開けます。管理者用は別の「管理者用ホーム」から入ります（ここでゲームごとの公開・調整中も切り替え。ユーザー用とはつながっていません）。

| | ホーム | 管理者用ホーム |
| --- | --- | --- |
| 本番 | `https://m3-royrun.github.io/babo/` | `https://m3-royrun.github.io/babo/admin/` |
| 開発 | `https://m3-royrun.github.io/babo/dev/` | `https://m3-royrun.github.io/babo/dev/admin/` |

### ばぼるーむ

| | ユーザー用 | 管理者用 |
| --- | --- | --- |
| 本番 | `https://m3-royrun.github.io/babo/app/` | `https://m3-royrun.github.io/babo/admin/app/` |
| 開発 | `https://m3-royrun.github.io/babo/dev/app/` | `https://m3-royrun.github.io/babo/dev/admin/app/` |

### ほろるーむ

ホロビートカードゲームの対戦シミュレーター。ばぼるーむと同じIDでログインします（管理者用は、カードの取り込み・公開・デッキ配布・更新履歴・ログ・プレイ学習）。

| | ユーザー用 | 管理者用 |
| --- | --- | --- |
| 本番 | `https://m3-royrun.github.io/babo/horo/` | `https://m3-royrun.github.io/babo/admin/horo/` |
| 開発 | `https://m3-royrun.github.io/babo/dev/horo/` | `https://m3-royrun.github.io/babo/dev/admin/horo/` |

### 開発だけのゲーム

| アプリ | 場所 | 説明 |
| --- | --- | --- |
| ドロボーにゃんこ | `https://m3-royrun.github.io/babo/dev/nyanko/` | ばぼるーむと同じIDで遊ぶミニゲーム。セーブデータはサーバーに自動保存 |
| ドロボーにゃんこ 管理者用 | `https://m3-royrun.github.io/babo/dev/nyanko-admin/` | ログ・コインの調整・ガチャの金額 |
| おとるーむ | `https://m3-royrun.github.io/babo/dev/autorica/` | オートリカの対戦シミュレーター。ばぼるーむの開発と同じIDでログイン。対戦記録はアカウントに自動保存 |
| おとるーむ 管理者用 | `https://m3-royrun.github.io/babo/dev/admin/autorica/` | 機士とオートリカの編集・公開・更新履歴・ログ・点検・自己テスト |
| にじるーむ | `https://m3-royrun.github.io/babo/dev/niji/` | NIJISANJI 7 Colors Card Game（にじなな）の対戦シミュレーター。ばぼるーむの開発と同じIDでログイン。デッキと対戦記録はアカウントに自動保存 |
| にじるーむ 管理者用 | `https://m3-royrun.github.io/babo/dev/admin/niji/` | カードの取り込み（ブックマークレット）・公開・デッキ配布・更新履歴・ログ・プレイ学習 |

### 別のリポジトリのゲーム

| アプリ | 場所 | 説明 |
| --- | --- | --- |
| 六刻の魔宴 | `https://m3-royrun.github.io/rokkoku/` | 2人用カードゲーム。ログインなし（元は `https://github.com/m3-royrun/rokkoku`） |

### 共通のこと

- どれも PWA です。スマホのブラウザで開いて「ホーム画面に追加」すると、アプリのように使えます
- ログインには、管理者が発行した ID とパスワードが必要です（招待制）
- カード情報（マスタ）はサーバーから取ってきて端末にキャッシュします。版が上がったときだけ取り直します
- ばぼるーむのデッキと対戦記録は端末に保存します。「バックアップ」を押すとサーバーに1つ保存でき、別の端末で読み込めます
- ほろるーむ・にじるーむのデッキと対戦記録、おとるーむの対戦記録は、アカウントに自動で保存します（どの端末でも同じ内容）
- オンライン対戦：「対戦」→「オンライン対戦」で、親が「ルームを作成」してルームIDを相手に伝え、子が「ルームに参加」でIDを入れると始まります。通信が切れたりアプリを閉じたりしても、3分以内に戻れば続きから遊べます（戻るまで持ち時間は止まります。対戦記録は残りません）
- プレイ履歴：「対戦」の「試合開始」の下に、このアプリで遊んだ対戦（CPU・オンラインも）が自動で残ります（ばぼるーむ・ほろるーむ・にじるーむ・おとるーむ。その端末だけに300戦まで。「対戦記録」タブとは別）
- ほろるーむ・にじるーむのオンライン対戦は、25秒以上通信が切れるとその対戦は終わりです（途中からの復帰はまだありません）

## しくみ

- Supabase：ログイン（Auth）、マスタの版（`master_meta`）、マスタ置き場（Storage の `master`、非公開）、アカウント発行（Edge Function `admin-users`）
- 権限：`profiles` に行があり止められていない人だけがマスタを読める。書けるのは `role = admin` の人だけ
- ほろるーむ：カードの一覧は `horo_master` 表、画像は `master` 置き場の `horo/img/`。にじるーむは `niji_master` と `niji/img/`、おとるーむは `autorica_master` と `autorica/img/`。カードの情報と画像はリポジトリに入れません
- GitHub Pages：`main` → 本番、`develop` → 開発 を自動で置く（`.github/workflows/deploy.yml`）

## 開発

```sh
node build.mjs        # dist/ に全部作る
node build.mjs dev    # 開発用だけ
```

データベースの変更は `supabase/migrations/` に SQL を足し、開発用 → 本番用の順に当てます。
ファイルの一覧と担当は `docs/REPO_MAP.md`、作業ルールは `CLAUDE.md`、安全対策は `SECURITY.md` を見てください。

# ばぼるーむ — バボカ!!BREAK 対戦シミュレーター（招待制）

ファンメイドの非公式ツールです。株式会社タカラトミーおよび公式とは関係ありません。

## 4つのアプリ

| | ユーザー用 | 管理者用 |
| --- | --- | --- |
| 本番 | `https://m3-royrun.github.io/babo/app/` | `https://m3-royrun.github.io/babo/admin/` |
| 開発 | `https://m3-royrun.github.io/babo/dev/app/` | `https://m3-royrun.github.io/babo/dev/admin/` |

ミニゲーム「ドロボーにゃんこ」：本番 `https://m3-royrun.github.io/babo/nyanko/`・開発 `https://m3-royrun.github.io/babo/dev/nyanko/`（ばぼるーむと同じIDで遊べます。セーブデータはサーバーに自動保存）

カードゲーム「六刻の魔宴」：開発 `https://m3-royrun.github.io/babo/dev/rokkoku/`（ログインなしで遊べます。対戦は端末の中だけで進み、どこにも通信しません）

- どれも PWA です。スマホのブラウザで開いて「ホーム画面に追加」すると、アプリのように使えます
- ログインには、管理者が発行した ID とパスワードが必要です（招待制）
- カード情報（マスタ）はサーバーから取ってきて端末にキャッシュします。版が上がったときだけ取り直します
- デッキと対戦記録はその端末だけに保存します（別の端末とは共有しません）
- オンライン対戦：「対戦」→「オンライン対戦」で、親が「ルームを作成」してルームIDを相手に伝え、子が「ルームに参加」でIDを入れると始まります。通信が切れたりアプリを閉じたりしても、3分以内に戻れば続きから遊べます（戻るまで持ち時間は止まります。対戦記録は残りません）

## しくみ

- Supabase：ログイン（Auth）、マスタの版（`master_meta`）、マスタ置き場（Storage の `master`、非公開）、アカウント発行（Edge Function `admin-users`）
- 権限：`profiles` に行があり止められていない人だけがマスタを読める。書けるのは `role = admin` の人だけ
- GitHub Pages：`main` → 本番、`develop` → 開発 を自動で置く（`.github/workflows/deploy.yml`）

## 開発

```sh
node build.mjs        # dist/ に4つとも作る
node build.mjs dev    # 開発用だけ
```

データベースの変更は `supabase/migrations/` に SQL を足し、開発用 → 本番用の順に当てます。
作業ルールは `CLAUDE.md`、安全対策は `SECURITY.md` を見てください。

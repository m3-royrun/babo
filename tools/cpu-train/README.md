# バボカのCPUの学習

CPU同士を画面なしで戦わせて、「この手は勝ちにつながるか」を小さなネットワークに覚えさせる。できた値が `src/js/shared/13c-cpu-net.js`。

必要なもの（リポジトリには入れない）：カード一覧 `../babo-cards.json`（管理者用「取り込み / 書き出し」の書き出し）、対戦に使うデッキ `decks.json`（`[{name, cards:{番号:枚数}}]`）、番号の表 `idx.json`（`{idx:{番号:n}, attr:[[8個の数値]]}`。`nIx()` と同じ特徴）、それを並べた `meta.bin`。

1. `gen.js`：自己対戦の記録を作る（先読みなし。ときどき、わざとほかの手を試す）。目標の値は「次の自分の場面の見積もり」と「セットを取れたか」を混ぜたもの（Watkins Q(λ)、λ=0.8）
2. `train.c`：記録から学習する（`gcc -O3 -march=native -ffast-math -fopenmp train.c -o train -lm`）
3. `nt.js`：元の考え方（net なし）と戦わせて強さを測る
4. `loop.sh`：1〜3 をくり返す。`export.py`：学習した値を `13c-cpu-net.js` に書き出す

`load.js`・`gen.js` は、学習用の写し（`NET` を差しかえられる版）を `src/` に置いて使う。入力の並び（`NZ`・`NC`・`ND`・`NZS`）を変えたら、`13b-cpu-deep.js`・`train.c`・`export.py` をそろえること。

2026-12-24：37デッキ・約15万試合。先読みなしどうしで、元の考え方に 全デッキ平均 68%・音駒 84%。

## バボカの「試合に勝てそうか」の見きわめ（`babo-val/`。できた値が `src/js/shared/13e-cpu-valnet.js`）

1. `gen2.js`：CPU同士（`13b-cpu-deep.js` の先読みなし）を戦わせて、ターンのはじめの盤面と、試合の勝ち負けを書き出す
2. `vfit.c`：学習する。`gcc -O3 -march=native -ffast-math -DSH=10 -o vfit vfit.c -lm -lpthread`
3. `export.js`：学習した値を `13e-cpu-valnet.js` に書き出す
4. `arena.js`：新しいCPUと前のCPUを戦わせて、勝率を測る（1手ずつ時間いっぱい考えるので、25分で約55試合）

`load.js`・`api2.js` は、共用ファイルを画面なしで読み込む部品。使うデッキ（`decks.json`）とカード（`babo-cards.json`）は、リポジトリに入れない。入力の並び（`valFeat`・`valZones`）を変えたら、学習し直す。

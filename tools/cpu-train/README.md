# バボカのCPUの学習

CPU同士を画面なしで戦わせて、「この手は勝ちにつながるか」を小さなネットワークに覚えさせる。できた値が `src/js/shared/13c-cpu-net.js`。

必要なもの（リポジトリには入れない）：カード一覧 `../babo-cards.json`（管理者用「取り込み / 書き出し」の書き出し）、対戦に使うデッキ `decks.json`（`[{name, cards:{番号:枚数}}]`）、番号の表 `idx.json`（`{idx:{番号:n}, attr:[[8個の数値]]}`。`nIx()` と同じ特徴）、それを並べた `meta.bin`。

1. `gen.js`：自己対戦の記録を作る（先読みなし。ときどき、わざとほかの手を試す）。目標の値は「次の自分の場面の見積もり」と「セットを取れたか」を混ぜたもの（Watkins Q(λ)、λ=0.8）
2. `train.c`：記録から学習する（`gcc -O3 -march=native -ffast-math -fopenmp train.c -o train -lm`）
3. `nt.js`：元の考え方（net なし）と戦わせて強さを測る
4. `loop.sh`：1〜3 をくり返す。`export.py`：学習した値を `13c-cpu-net.js` に書き出す

`load.js`・`gen.js` は、学習用の写し（`NET` を差しかえられる版）を `src/` に置いて使う。入力の並び（`NZ`・`NC`・`ND`・`NZS`）を変えたら、`13b-cpu-deep.js`・`train.c`・`export.py` をそろえること。

2026-12-24：37デッキ・約15万試合。先読みなしどうしで、元の考え方に 全デッキ平均 68%・音駒 84%。

// 学習した値を、アプリ用の net.js に書き出す: node export.js game fitの出力 中間の数
const fs=require('fs');const [,,g,f,h]=process.argv;const w=fs.readFileSync(f,'utf8').trim().split(',').map(x=>String(+(+x).toFixed(3)).replace(/^(-?)0\./,'$1.'));
const N={niji:'にじるーむ',marvel:'まべるーむ',horo:'ほろるーむ'}[g];
fs.writeFileSync(__dirname+'/../../../src/'+g+'/js/net.js',`/* ${N} — net.js：CPU が盤面を見きわめる値（使う所は card/c-look.js の netGuess、入れる数は cpu.js の Cpu.look.feat）\n * 自己対戦で覚えさせたもの。手で直さない（作り方は tools/cpu-train/README.md） */\nconst NET = { h: ${h}, w: '${w.join(' ')}' };\n`);console.log(g,w.length);

// develop の最新のコミットから、main（本番）に置く中身を作る：node tools/release.mjs 出力先
// 開発だけのゲームのフォルダ・SQL・/*DEV*/〜/*/DEV*/・docs/・tools/ を外す。名前が1つでも残っていたら止まる
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
const out = process.argv[2];
if (!out) throw new Error('出力先を書いてください');
if (existsSync(join(out, '.git', 'config')) || out === '.') throw new Error('空のフォルダを指定してください');
const git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 28 });
const SKIP = /^(src\/(nyanko|nyanko-admin|niji|auto)\/|docs\/|tools\/|CLAUDE\.md$|supabase\/migrations\/\d+_(nyanko|niji|autorica)\w*\.sql$)/;
const TEXT = /\.(m?js|ts|css|html|md|json|yml|sql|svg|txt)$|^\.gitignore$/;
const NG = /にじるーむ|にじなな|おとるーむ|オートリカ|autorica|\bniji|nijisanji|にゃんこ|nyanko|\/\*\/?DEV\*\//i;
rmSync(out, { recursive: true, force: true });
const bad = [];
const put = (f, b) => { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), b); if (NG.test(f) || (TEXT.test(f) && NG.test(b.toString()))) bad.push(`${f}：${NG.exec(b.toString())?.[0] || f}`); };
const files = git('ls-files', '-z').toString().split('\0').filter(Boolean).filter(f => !SKIP.test(f));
for (const f of files) {
  let b = git('show', `HEAD:${f}`);
  if (TEXT.test(f)) b = Buffer.from(b.toString().replace(/[ \t]*\/\*DEV\*\/[\s\S]*?\/\*\/DEV\*\/\n?/g, ''));
  put(f, b);
}
put('CLAUDE.md', readFileSync('tools/main-CLAUDE.md'));
if (bad.length) { rmSync(out, { recursive: true, force: true }); throw new Error('開発だけのゲームの名前が残っています：\n' + bad.join('\n')); }
console.log(`${files.length + 1} ファイルを作りました：${out}`);

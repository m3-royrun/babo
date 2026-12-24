// 途中の盤面を写して再開した結果が、本物の続きと同じか
(async()=>{for(const g of process.argv[2]?[process.argv[2]]:['horo','niji','marvel']){const A=require('./lib.js')(g),C=A.mkCpu(),D=A.pool().map(x=>x[1]);
const ids=A.cards.filter(c=>c.k!=='C').map(c=>c.id),R=n=>Math.random()*n|0,mix=()=>{const d={};let n=0;if(g==='niji'){const ch=A.cards.filter(c=>c.k==='C');d[ch[R(ch.length)].id]=1;}while(n<50){const c=ids[R(ids.length)],k=Math.min(3,50-n);if(d[c])continue;d[c]=k;n+=k;}return d;};
const mk=st=>{const f=()=>{f.s=(f.s+0x6d2b79f5)|0;let t=Math.imul(f.s^(f.s>>>15),1|f.s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};f.s=st;return f;};
const sig=G=>JSON.stringify([G.winner,G.reason.replace(/^.*?(の|が)/,''),G.round,G.P]);const cnt={},bad={};const t=Date.now();
const det=(G,r)=>{G.mm=null;G.rand();const no=r.opts.filter(o=>o.k!=='man');const h=(G.rand.s>>>3)%7;return h<2?r.opts.indexOf(no[(G.rand.s>>>7)%no.length]):C.pick(G,r,1);}; // 乱数の状態だけで決まる選び方
for(let i=0;i<(g==='marvel'?60:200);i++){const saves=[];const G=new A.Game({decks:[i%2?mix():D[R(D.length)],i%3?mix():D[R(D.length)]],names:['A','B'],seed:i,v:3,mode:'cpu'},A.db,{});G.rand=mk(i+5);let n=0;
 G.io={ask:r=>{n++;if(G.pt&&G.pt.k===r.act&&saves.length<40&&Math.random()<.15){const F=G.fork(null,mk(G.rand.s));F.io={ask:r=>{return det(F,r)}};saves.push([F,r.act+(G.pt.kind||'')]);}return det(G,r);}};
 try{await G.play();}catch(e){bad['本体 '+e.message]=1;continue;}const a=sig(G);
 for(const [F,k] of saves){cnt[k]=(cnt[k]||0)+1;try{await F.resume();if(sig(F)!==a){const z='ちがう '+k;bad[z]=(bad[z]||0)+1;}}catch(e){bad[k+' '+(e.stack||e).split('\n').slice(0,2).join('|')]=1;}}}
console.log(g,cnt,bad,Date.now()-t+'ms');}})();

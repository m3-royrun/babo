// 同じ種の試合が同じかを確かめる: node hash.js game n [root]
const g=process.argv[2],N=+process.argv[3],A=require('./lib.js')(g,{root:process.argv[4]}),C=A.mkCpu(),cr=require('crypto');
const D=A.pool().map(x=>x[1]);
const ids=A.cards.filter(c=>c.k!=='C').map(c=>c.id);let s=7;const rnd=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};
// まぜこぜデッキ（いろいろな効果を通す）
const mix=()=>{const d={};let n=0;if(g==='niji'){const ch=A.cards.filter(c=>c.k==='C');d[ch[rnd()*ch.length|0].id]=1;}while(n<50){const c=ids[rnd()*ids.length|0];const k=Math.min(3,50-n);if(d[c])continue;d[c]=k;n+=k;}return d;};
(async()=>{const h=cr.createHash('md5');let t=Date.now(),er={};for(let i=0;i<N;i++){const X=[i%3?mix():D[i%D.length],i%2?mix():D[(i*7)%D.length]];let rs=i;const rr=()=>{rs=(rs*1103515245+12345)&0x7fffffff;return rs/0x7fffffff;};
 try{const pk=(G,r)=>{let v=C.pick(G,r,1);if(rr()<.2){const L=r.opts.map((o,j)=>j).filter(j=>r.opts[j].k!=='man');v=L[rr()*L.length|0];}return v;};const G=await A.play(X,[pk,pk],i+1);h.update(JSON.stringify([G.winner,G.reason,G.log.map(x=>x.t)]));}catch(e){er[e.message]=(er[e.message]||0)+1;h.update(e.message);}}
console.log(g,h.digest('hex'),((Date.now()-t)/N).toFixed(1)+'ms/試合',er);})();

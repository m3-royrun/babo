// node collect.js game 秒 out  : 自己対戦でターンの始まりの盤面と勝敗を集める
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads'),fs=require('fs');
const [,,g,sec,out]=isMainThread?process.argv:[,,...workerData];
if(isMainThread){const N=+process.env.WK||2;const fd=fs.openSync(out,'w');let n=0,d=0;for(let i=0;i<N;i++){const w=new Worker(__filename,{workerData:[g,sec,out]});w.on('message',b=>{fs.writeSync(fd,Buffer.from(b));n+=b.byteLength;});w.on('exit',()=>{if(++d===N)console.log(g,'場面の大きさ',n);});}}
else (async()=>{const A=require('./lib.js')(g),F=(G,p,C)=>C.look.feat(G,p),C=A.mkCpu(process.env.CPUF,process.env.CPUW?JSON.parse(process.env.CPUW):null);const D=A.pool().map(x=>x[1]);
const end=Date.now()+sec*1000,ex=.06;while(Date.now()<end){const S=[];let rd=0;const pk=(G,r)=>{if(G.round!==rd&&G.round>1){rd=G.round;for(const p of [0,1])S.push([p,[...F(G,p,C),...F(G,1-p,C),g==='horo'?0:G.turn===p?1:-1]]);}rd=G.round;if(Math.random()<ex){const o=r.opts.map((x,i)=>i).filter(i=>r.opts[i].k!=='man');return o[Math.random()*o.length|0];}return C.pick(G,r,1);};
 try{const G=await A.play([D[Math.random()*D.length|0],D[Math.random()*D.length|0]],[pk,pk],Math.random()*1e9|0);if(G.winner==null)continue;const k=S.length;for(let i=0;i<k;i++)S[i]=[...S[i][1],G.winner===S[i][0]?1:0];parentPort.postMessage(new Float32Array(S.flat()).buffer);}catch(e){}}})();

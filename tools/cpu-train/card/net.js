const fs=require('fs');
module.exports=(g,file,H,C)=>{const w=Float32Array.from(fs.readFileSync(file,'utf8').split(','),Number);let I;if(H)I=(w.length-1-H)/H-1;else I=w.length-1;
return (G,p)=>{const f=()=>{const x=[...C.look.feat(G,p),...C.look.feat(G,1-p),g==='horo'?0:G.turn===p?1:-1];let z=0;if(H){const o=H*(I+1);z=w[o+H];for(let a=0;a<H;a++){const u=a*(I+1);let y=w[u+I];for(let j=0;j<I;j++)y+=w[u+j]*x[j];z+=w[o+a]*Math.tanh(y);}}else{z=w[I];for(let j=0;j<I;j++)z+=w[j]*x[j];}return 1/(1+Math.exp(-z));};return G.pure?G.pure(f):f();};};

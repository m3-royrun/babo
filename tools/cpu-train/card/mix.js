// 同じ色・クラスの中でカードを何種類か入れかえたデッキ
module.exports=(A,g)=>{const no=id=>id.split('_')[0],U=A.cards.filter(c=>c.id===no(c.id)),db=A.db,R=n=>Math.random()*n|0;
return{mix(d){const o={...d},k=1+R(5);let ch=null;if(g==='niji')ch=Object.keys(d).map(i=>db[i]).find(c=>c.k==='C');for(let i=0;i<k;i++){const ks=Object.keys(o).filter(x=>db[x]&&db[x].k!=="C");if(!ks.length)break;const a=ks[R(ks.length)],n=o[a];for(let t=0;t<60;t++){const c=U[R(U.length)];if(o[c.id]||c.k==='C'||(g==='niji'?c.c!==db[a].c&&c.c!==ch.c:c.c!==db[a].c))continue;delete o[a];o[c.id]=n;break;}}return o;}}};

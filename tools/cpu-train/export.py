import json,base64,sys,numpy as np
f=sys.argv[1];J=json.load(open('idx.json'));a=np.fromfile(f,'<f4');n=len(J['attr']);H1,H2=int(a[0]),int(a[1]);o=2;out=[];b=b''
for nm,k in [('E',n*16),('W1',680*H1),('b1',H1),('W2',H2*H1),('b2',H2),('W3',H2),('b3',1)]:
    x=a[o:o+k];o+=k;s=float(np.abs(x).max())/32767 or 1;b+=np.round(x/s).astype('<i2').tobytes();out.append((nm,k,float('%.9g'%s)))
nos=['']*n
for k,i in J['idx'].items(): nos[i]=k
js='''/* バボカ!!BREAK 対戦シミュレーター — 13c-cpu-net.js
 * CPUの学習した値（作るのは tools/cpu-train。手で直さない）。使うのは 13b-cpu-deep.js
 *   no … カード番号の並び（カードの名前・文・数値は入れない）／ d … 値を16ビットの整数にして base64 にしたもの／ s … [名前, 個数, 倍率] */
const NET = (({ no, s, d, ...x }) => {
  const b = Uint8Array.from(atob(d), c => c.charCodeAt(0)),
    v = new DataView(b.buffer);
  let o = 0;
  for (const [k, n, m] of s) {
    const a = (x[k] = new Float32Array(n));
    for (let i = 0; i < n; i++, o += 2) a[i] = v.getInt16(o, true) * m;
  }
  x.idx = Object.fromEntries(no.split(' ').map((n, i) => [n, i]).slice(1));
  return x;
})({
  H1: %d,
  H2: %d,
  bias: 0.1, // 「ふだんの考え方」の手に足す点
  no: '%s',
  s: %s,
  d: '%s',
});
'''%(H1,H2,' '.join(['-']+nos[1:]),json.dumps(out),base64.b64encode(b).decode())
open(sys.argv[2],'w').write(js);print(len(js))

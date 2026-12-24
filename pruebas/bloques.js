const K=require('../kernel.js'); let bad=0; const I=[1,0,0,0,1,0,0,0,1];
const t0=Date.now(); let n=0;
for(const kind of ['recto','rampa','redondo','arco']) for(const [a,b] of [[1,1],[1,2],[2,1],[1,4],[2,2],[2,3],[2,4],[4,1],[3,5],[14,14],[1,14]]) for(const h of [1,3,6]) for(const liso of [false,true]) for(const c of [0,.1,.25]){
  if(kind==='rampa'&&b<2)continue; if(kind==='arco'&&(b<3||h<3))continue; if((kind!=='recto')&&(a*b>40))continue;
  const o={n:a,m:b,h,liso,c,kind}, m=K.shape('brick',[1,1,1],o), e=K.openEdges(m), s=K.sizeOf(K.bbox(m.v)), q=K.brickSize(o), v=K.volume(m); n++;
  if(e||v<=0||s.some((x,i)=>Math.abs(x-q[i])>.011)){bad++; if(bad<15)console.log('MAL',JSON.stringify(o),'abiertas',e,'vol',v.toFixed(0),s.map(x=>x.toFixed(2)).join('×'),'debía',q.map(x=>x.toFixed(2)).join('×'))}
}
console.log('bloques',n,'malos',bad,'ms',Date.now()-t0);
// ¿encajan? un bloque montado sobre otro no debe chocar más de lo que da la holgura
for(const c of [0,.05,.1,.15,.2]){ const A=K.brick({n:2,m:4,h:3,c}),B=K.transform(K.brick({n:2,m:4,h:3,c}),I,[0,0,9.6]); const x=K.weld(K.bool(K.prep(A,1e-4,1),K.prep(B,1e-4,2),2),1e-3); const C=K.transform(K.brick({n:2,m:4,h:3,c}),I,[8,16,9.6]), y=K.weld(K.bool(K.prep(A,1e-4,1),K.prep(C,1e-4,2),2),1e-3); console.log('holgura',c,'choque alineado',K.volume(x).toFixed(3),'mm³ · desplazado',K.volume(y).toFixed(3),'mm³') }
for(const [k,o] of [['rampa',{n:2,m:2,h:3}],["arco",{n:1,m:4,h:3}],["arco",{n:2,m:6,h:6}],['redondo',{n:2,m:2,h:3}],['redondo',{n:1,m:1,h:3}]]){ const A=K.brick({n:4,m:6,h:3,c:.1}),B=K.transform(K.brick({...o,c:.1,kind:k}),I,[o.n%2?4:0,(o.m%2)?4:0,9.6]); const x=K.weld(K.bool(K.prep(A,1e-4,1),K.prep(B,1e-4,2),2),1e-3); console.log(k,o.n+'×'+o.m,'sobre bloque: choque',K.volume(x).toFixed(3),'mm³') }
const big=Date.now(); const L=[]; for(let i=0;i<18;i++)L.push({mesh:K.brick({n:2,m:4,h:3}),R:I,c:[(i%6)*18,(i/6|0)*34,0]}); const m=K.bake(L); console.log('18 bloques juntos',Date.now()-big,'ms, abiertas',K.openEdges(m),'tri',m.t.length/3);

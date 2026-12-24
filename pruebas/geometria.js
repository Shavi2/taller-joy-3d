const K=require('../kernel.js');
const S=['box','cyl','cone','sphere','dome','egg','capsule','torus','pyr','wedge','roof','half','arch','spring','rev','poly','prism','star','heart','moon','drop','cloud','cross','arrow','bolt','gear','tube'];
const r=K.rng(+process.argv[2]||1), N=+process.argv[3]||400;
const pick=a=>a[Math.floor(r()*a.length)], I=[1,0,0,0,1,0,0,0,1];
let bad=0, dirty=0, tmax=0, t0=Date.now();
for(let i=0;i<N;i++){
  const mk=()=>{const nice=r()<.6; const s=[0,1,2].map(()=>nice?pick([5,10,20,20,30]):3+r()*30); const t=pick(S);
    const o={r:r()<.4?pick([1,2,4]):0,all:r()<.5,n:t==='gear'?14:r()<.3?pick([3,4,6,8]):undefined,g:2,k:r()<.5?.5:undefined,hole:3,twist:r()<.2?40:0};
    const R=nice?K.rot([pick([0,0,90,180]),pick([0,0,90]),pick([0,0,45,90])]):K.rot([r()*360,r()*360,r()*360]);
    const c=nice?[0,1,2].map(()=>pick([0,0,5,10,-5,-10])):[0,1,2].map(()=>r()*24-12);
    return {t,s,o,R,c,m:K.transform(K.shape(t,s,o),R,c)}};
  const a=mk(), b=mk(); const f0=K.fails, q=Date.now();
  const A=K.prep(a.m,1.6e-4,i*2+1),B=K.prep(b.m,1.6e-4,i*2+2);
  let U,D,X;
  try{ U=K.weld(K.bool(A,B,0),1e-3);D=K.weld(K.bool(A,B,1),1e-3);X=K.weld(K.bool(A,B,2),1e-3);}catch(e){console.log('EXC',i,a.t,b.t,e.message);bad++;continue}
  tmax=Math.max(tmax,Date.now()-q);
  const va=K.volume(A),vb=K.volume(B),vu=K.volume(U),vd=K.volume(D),vx=K.volume(X),tol=.02+1e-3*(va+vb)*.05+ .0012*(K.analyse(A).area+K.analyse(B).area)*.5;
  const oe=[U,D,X].map(K.openEdges), e1=Math.abs(vu+vx-va-vb), e2=Math.abs(vd+vx-va);
  if(U.dirty||D.dirty||X.dirty) {dirty++; console.log('SUCIO',i,a.t,b.t,JSON.stringify([a.s,b.s]));}
  if(oe.some(x=>x)||e1>tol||e2>tol){bad++; if(bad<12)console.log('MAL',i,a.t,b.t,'abiertas',oe,'err',e1.toFixed(3),e2.toFixed(3),'tol',tol.toFixed(3),'v',va.toFixed(1),vb.toFixed(1),vx.toFixed(1))}
}
console.log('casos',N,'malos',bad,'sucios',dirty,'reintentos',K.fails,'ms medio',((Date.now()-t0)/N).toFixed(1),'peor',tmax);

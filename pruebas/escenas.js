// escenas de varias piezas con agujeros, comparadas con un muestreo de puntos
const K=require('../kernel.js');
const S=['box','cyl','cone','sphere','dome','torus','pyr','wedge','roof','half','arch','prism','star','heart','cross','gear','tube','cloud'];
const r=K.rng(+process.argv[2]||1), N=+process.argv[3]||60, pick=a=>a[Math.floor(r()*a.length)];
let bad=0,t0=Date.now(),worst=0;
for(let i=0;i<N;i++){
  const n=4+Math.floor(r()*10), P=[];
  for(let j=0;j<n;j++){const s=[0,1,2].map(()=>pick([4,6,10,10,15,20])), t=pick(S);P.push({mesh:K.shape(t,s,{r:pick([0,0,1]),n:t==='gear'?12:undefined,g:1.5,hole:2}),R:K.rot([pick([0,0,0,90,30]),0,pick([0,0,45,90])]),c:[0,1,2].map(()=>pick([0,5,10,-5,-10,2.5])),hole:j>1&&r()<.35,src:j})}
  const f0=K.fails,q=Date.now(); const M=K.bake(P); worst=Math.max(worst,Date.now()-q);
  const oe=K.openEdges(M), v=K.volume(M);
  const T=P.map(p=>{const m=K.transform(p.mesh,p.R,p.c);return {m,T:K.bvh(m),b:K.bbox(m.v),h:p.hole}});
  const b=[-25,-25,-25,25,25,25]; let c=0; const n2=20000;
  for(let k=0;k<n2;k++){const p=[0,1,2].map(a=>b[a]+r()*(b[a+3]-b[a])); let ins=false,ho=false; for(const x of T){ if(p.some((u,a)=>u<x.b[a]||u>x.b[a+3]))continue; if(x.h?ho:ins)continue; if(K.winding(x.m,x.T,p)>0){ if(x.h)ho=true; else ins=true; } } if(ins&&!ho)c++;}
  const vm=c/n2*125000, sd=Math.sqrt(c/n2*(1-c/n2)/n2)*125000;
  if(oe||M.dirty||Math.abs(v-vm)>4.5*sd+5){bad++;console.log('MAL',i,'abiertas',oe,'sucio',!!M.dirty,'vol',v.toFixed(0),'muestreo',vm.toFixed(0),'±',sd.toFixed(0))}
}
console.log('escenas',N,'malas',bad,'peor bake ms',worst,'total s',((Date.now()-t0)/1000).toFixed(1));

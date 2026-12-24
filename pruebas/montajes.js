// Comprueba los montajes de bloques: que nada choque, que cada bloque enganche con otro y que todo quede unido
const K=require('../kernel.js'); globalThis.K=K; require('../library.js'); const LIB=globalThis.LIB, I=[1,0,0,0,1,0,0,0,1]; let mal=0;
const rot=(p,g)=>{const a=Math.round(g/90)*Math.PI/2,C=Math.round(Math.cos(a)),S=Math.round(Math.sin(a));return [p[0]*C-p[1]*S,p[0]*S+p[1]*C]};
// cuadros por donde un bloque se puede agarrar por debajo
const agarra=(o,p)=>{const q=K.brickOpts(o),y1=-q.m*4+4,y2=q.m*4-4;if(q.kind==='arco')return Math.abs(p[1]-y1)<1||Math.abs(p[1]-y2)<1;if(q.kind==='invertida')return Math.abs(p[1]-y2)<1;if(q.kind==='flor')return Math.hypot(...p)<1;return true};
const solo=process.argv[2];
for(const L of LIB.filter(l=>l.loose&&(!solo||l.id===solo))){
  const N=L.make({},null), B=N.filter(n=>n.t==='brick').map((n,i)=>{const o={...n.o,c:.1},g=n.r?n.r[2]:0,lib=(K.TIPOS[o.kind]||{}).libre,m0=K.shape('brick',[1,1,1],o),R=K.rot(n.r||[0,0,0]),b=K.bbox(K.transform(m0,R,[0,0,0]).v),c=[n.at[0]-(b[0]+b[3])/2,n.at[1]-(b[1]+b[4])/2,n.at[2]-b[2]],m=K.transform(m0,R,c),q=K.brickOpts(o),z=Math.round(n.at[2]/3.2*100)/100;
    const w=p=>{const a=rot(p,g);return [a[0]+c[0],a[1]+c[1]]}; return {i,o:q,lib,m,b:K.bbox(m.v),z,top:z+q.h,col:n.col,abajo:lib?[]:K.brickCells(o).filter(p=>agarra(o,p)).map(w),arriba:lib?[]:[...K.brickStuds(o),...(q.kind==='cono'&&q.n===2?[[0,0]]:[])].map(w),nom:(q.kind||'')+' '+q.n+'x'+q.m+'x'+q.h+' '+n.col+' nivel '+z+' ('+n.at.map(x=>+(x/8).toFixed(1)).slice(0,2)+')'}});
  let choques=0,sueltos=0; const p=B.map((_,i)=>i),f=i=>{while(p[i]!==i)i=p[i];return i};
  for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const a=B[i],b=B[j]; if([0,1,2].some(k=>a.b[k]>b.b[k+3]-.01||b.b[k]>a.b[k+3]-.01))continue; const v=K.volume(K.weld(K.bool(K.prep(a.m,1e-4,3),K.prep(b.m,1e-4,8),2),1e-3)); if(v>.4){choques++; if(choques<8)console.log('  choca',v.toFixed(1),'mm³:',a.nom,'con',b.nom)}}
  const une=(lo,hi)=>Math.abs(lo.top-hi.z)<.02?lo.arriba.filter(s=>hi.abajo.some(c=>Math.hypot(s[0]-c[0],s[1]-c[1])<.6)).length:0;
  for(const a of B){if(a.lib)continue; let k=0; for(const b of B)if(b!==a&&!b.lib){const u=une(b,a)+une(a,b); if(u){k+=u;p[f(a.i)]=f(b.i)}} if(!k){sueltos++;console.log('  sin enganchar:',a.nom)}}
  const G=new Set(B.filter(b=>!b.lib).map(b=>f(b.i))).size, t=[0,1,2].map(k=>Math.max(...B.map(b=>b.b[k+3]))-Math.min(...B.map(b=>b.b[k]))), z0=Math.min(...B.map(b=>b.b[2])), ok=!choques&&!sueltos&&G===1&&t.every(x=>x<=118)&&Math.abs(z0)<.3;
  if(!ok)mal++; console.log(ok?'ok ':'MAL',L.id.padEnd(18),B.length,'bloques',t.map(x=>x.toFixed(0)).join('×')+' mm','choques',choques,'sin enganchar',sueltos,'grupos',G,'z0',z0.toFixed(2));
}
console.log('montajes con fallos:',mal);
// letras y figuras: cada una sale en una sola pieza
const piezas=m=>{const n=m.v.length/3,p=Array.from({length:n},(_,i)=>i),f=i=>{while(p[i]!==i)i=p[i]=p[p[i]];return i};for(let i=0;i<m.t.length;i+=3){p[f(m.t[i])]=f(m.t[i+1]);p[f(m.t[i+2])]=f(m.t[i+1])}const s=new Set();for(let i=0;i<m.t.length;i++)s.add(f(m.t[i]));return s.size};
let r=[],t0=Date.now(); const A=LIB.find(l=>l.id==='letra-botones'),F=LIB.find(l=>l.id==='figura-botones'); if(A&&!solo){for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789Ñ'){const n=A.make({t:c,h:'1'})[0],m=K.brick({...n.o,c:.1});r.push([c,piezas(m),K.openEdges(m)])}for(const [d] of F.params[0].opts){const n=F.make({d,h:'1'})[0],m=K.brick({...n.o,c:.1});r.push([d,piezas(m),K.openEdges(m)])}
const x=r.filter(q=>q[1]!==1||q[2]);console.log('letras y figuras',r.length,'mal:',JSON.stringify(x),Date.now()-t0,'ms');
for(const c of 'KMNWXZ24Ñ')console.log(c+'\n'+A.make({t:c,h:'1'})[0].o.f.join('\n'))}

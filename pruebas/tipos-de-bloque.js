// Cada tipo de bloque en muchas medidas: malla cerrada, tamaño exacto, no choca con los botones de abajo y agarra
const K=require('../kernel.js'), I=[1,0,0,0,1,0,0,0,1]; let bad=0,n=0; const t0=Date.now(), peor={};
const CORAZON=['.##.##.','#######','#######','.#####.','..###..','...#...'];
const inter=(A,B)=>K.volume(K.weld(K.bool(K.prep(A,1e-4,1),K.prep(B,1e-4,2),2),1e-3));
const solo=process.argv[2];
for(const kind of Object.keys(K.TIPOS)){ if(solo&&solo!==kind)continue; const T=K.TIPOS[kind], seen=new Set(); let k0=0,b0=0,noG=0;
  for(const [a,b] of [[1,1],[1,2],[2,1],[1,4],[2,2],[2,3],[2,4],[3,3],[4,1],[4,2],[4,4],[3,5],[6,6],[6,4],[5,5],[8,8],[1,8]]) for(const h of [1,3,6,9]) for(const c of [.05,.1,.2]) { const o={n:a,m:b,h,c,kind,...(kind==='forma'?{f:CORAZON}:{})},q=K.brickOpts(o),key=JSON.stringify(q); if(seen.has(key))continue; seen.add(key); n++;k0++;
    const t1=Date.now(),m=K.brick(o),ms=Date.now()-t1,e=K.openEdges(m),B=K.bbox(m.v),s=K.sizeOf(B),z=K.brickSize(o),v=K.volume(m); peor[kind]=Math.max(peor[kind]||0,ms); let mal=e||v<=0||s.some((x,i)=>Math.abs(x-z[i])>.03)||Math.abs(B[2])>.002; let msg='';
    if(!T.libre&&!mal&&c===.1){ // suelo de botones debajo
      const st=r=>K.bake(K.brickCells(o).map(p=>({mesh:K.shape('cyl',[2*r,2*r,1.8],{}),R:I,c:[p[0],p[1],.9]}))); const ch=inter(m,st(2.4)); if(ch>.02){mal=true;msg+=' choca '+ch.toFixed(3)} const ag=inter(m,st(2.4+c+.08)); if(ag<.05){noG++;msg+=' no agarra '+ag.toFixed(3);mal=true} }
    if(mal){bad++;b0++; if(b0<6)console.log('MAL',JSON.stringify(q),'abiertas',e,'vol',v.toFixed(0),s.map(x=>x.toFixed(2)).join('×'),'debía',z.map(x=>x.toFixed(2)).join('×'),'z0',B[2].toFixed(3),msg)} }
  console.log(kind.padEnd(10),k0,'casos',b0,'malos · peor',peor[kind],'ms'); }
for(const o of [{n:2,m:4,h:3,x2:1},{n:2,m:2,h:1,x2:1},{n:3,m:3,h:3,x2:1,kind:'cilindro'}]){const m=K.brick(o),s=K.sizeOf(K.bbox(m.v)),z=K.brickSize(o);const ok=!K.openEdges(m)&&s.every((x,i)=>Math.abs(x-z[i])<.05); if(!ok)bad++; console.log('grande',JSON.stringify(o),ok?'bien':'MAL',z)}
console.log('total',n,'malos',bad,'ms',Date.now()-t0);

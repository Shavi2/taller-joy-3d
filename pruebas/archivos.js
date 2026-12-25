const K=require('../kernel.js'); const zlib=require('zlib'); const ok=(c,m)=>console.log(c?'ok ':'MAL',m);
const I=[1,0,0,0,1,0,0,0,1];
(async()=>{
 // STL ida y vuelta
 const m=K.bake([{mesh:K.shape('box',[30,20,10],{r:3,all:true}),R:I,c:[0,0,5]},{mesh:K.shape('cyl',[8,8,30]),R:I,c:[0,0,5],hole:true}]);
 const b=K.writeSTL(m); const q=K.repair(K.parseSTL(b)); ok(q.open===0&&Math.abs(K.volume(q.mesh)-K.volume(m))<.05,'STL binario '+(b.byteLength/1024).toFixed(0)+' KB, abiertas '+q.open);
 let asc='solid x\n'; for(let i=0;i<m.t.length;i+=3){asc+='facet normal 0 0 0\n outer loop\n';for(let k=0;k<3;k++){const a=m.t[i+k]*3;asc+=`  vertex ${m.v[a].toExponential(6)} ${m.v[a+1]} ${m.v[a+2]}\n`}asc+=' endloop\nendfacet\n'} asc+='endsolid x\n';
 const q2=K.repair(K.parseSTL(new TextEncoder().encode(asc).buffer)); ok(q2.open===0,'STL texto');
 let obj='o a\n'; for(let i=0;i<m.v.length;i+=3)obj+=`v ${m.v[i]} ${m.v[i+1]} ${m.v[i+2]}\n`; for(let i=0;i<m.t.length;i+=3)obj+=`f ${m.t[i]+1}/1/1 ${m.t[i+1]+1}//2 ${m.t[i+2]+1}\n`; ok(K.repair(K.parseOBJ(obj)).open===0,'OBJ');
 // hueco + cara invertida
 const t=Array.from(m.t); t.splice(300,6); const x=t[10];t[10]=t[11];t[11]=x; const q3=K.repair({v:m.v,t:Uint32Array.from(t)}); ok(q3.open===0&&Math.abs(K.volume(q3.mesh)-K.volume(m))<2,'reparar hueco y cara invertida, abiertas '+q3.open+' tapados '+q3.filled);
 // 3MF con componentes estilo Bambu, comprimido
 const mk=(name,data)=>({name,data:Buffer.from(data)});
 const cube=K.shape('box',[10,10,10]); const xml=(id,m)=>`<object id="${id}" type="model"><mesh><vertices>${Array.from({length:m.v.length/3},(_,i)=>`<vertex x="${m.v[i*3]}" y="${m.v[i*3+1]}" z="${m.v[i*3+2]}"/>`).join('')}</vertices><triangles>${Array.from({length:m.t.length/3},(_,i)=>`<triangle v1="${m.t[i*3]}" v2="${m.t[i*3+1]}" v3="${m.t[i*3+2]}"/>`).join('')}</triangles></mesh></object>`;
 const root=`<?xml version="1.0"?><model unit="millimeter" xmlns:p="x"><resources><object id="8" type="model"><components><component p:path="/3D/Objects/object_1.model" objectid="1" transform="2 0 0 0 1 0 0 0 1 5 6 7"/></components></object></resources><build><item objectid="8" transform="0 1 0 -1 0 0 0 0 1 100 100 5"/></build></model>`;
 const files=[mk('3D/3dmodel.model',root),mk('3D/Objects/object_1.model',`<model unit="millimeter"><resources>${xml(1,cube)}</resources></model>`)];
 const defl=files.map(f=>({name:f.name,raw:f.data,c:zlib.deflateRawSync(f.data)})); // zip con deflate
 const P=[],C=[];let o=0; for(const f of defl){const n=Buffer.from(f.name),h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(8,8);h.writeUInt32LE(f.c.length,18);h.writeUInt32LE(f.raw.length,22);h.writeUInt16LE(n.length,26);const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(8,10);c.writeUInt32LE(f.c.length,20);c.writeUInt32LE(f.raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(o,42);P.push(h,n,f.c);C.push(c,n);o+=30+n.length+f.c.length}
 const cs=Buffer.concat(C),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(2,8);e.writeUInt16LE(2,10);e.writeUInt32LE(cs.length,12);e.writeUInt32LE(o,16); const zip=Buffer.concat([...P,cs,e]);
 const L=await K.parse3MF(zip.buffer.slice(zip.byteOffset,zip.byteOffset+zip.length)); const bb=K.bbox(L[0].v); ok(L.length===1&&Math.abs(K.volume(L[0])-2000)<1e-6&&Math.abs(K.sizeOf(bb)[1]-20)<1e-9&&bb.map(v=>v.toFixed(2)).join()===[89,95,7,99,115,17].map(v=>v.toFixed(2)).join(),'3MF con componentes y giros: '+bb.map(v=>v.toFixed(1)));
 // ZIP propio
 const z=K.writeZIP([{name:'pieza ñ.stl',data:new Uint8Array(b)},{name:'b.txt',data:new TextEncoder().encode('hola')}]); const zl=K.zipList(z.buffer); ok(zl.length===2&&zl[0].name==='pieza ñ.stl'&&Buffer.compare(Buffer.from(await zl[0].read()),Buffer.from(b))===0,'ZIP ida y vuelta');

 // partir
 for(const [n,mesh] of [['esfera 200',K.shape('sphere',[200,200,200])],['caja 300x100x40 hueca',K.bake([{mesh:K.shape('box',[300,100,40],{r:6}),R:I,c:[0,0,0]},{mesh:K.shape('box',[290,90,40],{r:4}),R:I,c:[0,0,5],hole:true}])],['toro',K.shape('torus',[230,230,40])]]){
  const t0=Date.now(),s=K.split(mesh,[118,118,118],true); const v=s.parts.reduce((a,p)=>a+K.volume(p.mesh),0); const op=s.parts.reduce((a,p)=>a+K.openEdges(p.mesh),0), fits=s.parts.every(p=>K.sizeOf(K.bbox(p.mesh.v)).every(x=>x<=118.01));
  ok(op===0&&fits,`partir ${n}: ${s.parts.length} trozos (${s.n}), ${s.pins} agujeros, volumen ${(v/K.volume(mesh)*100).toFixed(2)} %, abiertas ${op}, ${Date.now()-t0} ms`);
 }
 // postura
 const mush=K.bake([{mesh:K.shape('cyl',[10,10,40]),R:I,c:[0,0,20]},{mesh:K.shape('cyl',[50,50,6]),R:I,c:[0,0,43]}]); const A=K.analyse(mush), p=K.bestPose(mush,[120,120,120]), B=K.analyse(K.transform(mush,p.R,[0,0,0])); ok(A.over>1000&&B.over<50,`postura seta: voladizo ${A.over.toFixed(0)} → ${B.over.toFixed(0)} mm², base ${B.base.toFixed(0)}`);
 const T=K.transform(K.shape('box',[80,30,4]),K.rot([33,12,70]),[0,0,0]),p2=K.bestPose(T,[120,120,120]),B2=K.analyse(K.transform(T,p2.R,[0,0,0])); ok(B2.size[2]<4.1,'postura placa inclinada: alto '+B2.size[2].toFixed(2));
 for(const r of [[10,20,30],[90,0,45],[0,90,0],[-120,33,170],[180,0,0]]){const R=K.rot(r),R2=K.rot(K.euler(R)); if(R.some((x,i)=>Math.abs(x-R2[i])>1e-4))console.log('MAL euler',r,K.euler(R))}
 // contornos
 const w=200,a=new Float32Array(w*w); for(let y=0;y<w;y++)for(let x=0;x<w;x++){const d=Math.hypot(x-100,y-100);a[y*w+x]=d<60&&d>30?1:0} const P1=K.nest(K.trace(a,w,w,.5,.2)); ok(P1.length===1&&P1[0].holes.length===1&&Math.abs(K.areaOf(P1[0].outer)-Math.PI*3600)<120,'trazar anillo: puntos '+P1[0].outer.length);
 const D=K.sdf(a,w,w,.5),P2=K.nest(K.trace(D,w,w,-10,.2)); ok(Math.abs(Math.sqrt(K.areaOf(P2[0].outer)/Math.PI)-70)<.6,'ensanchar 10 px: radio '+Math.sqrt(K.areaOf(P2[0].outer)/Math.PI).toFixed(2));
 const H=new Float32Array(120*90).map((_,i)=>Math.sin(i/50)+1), R=K.relief(H,120,90,100,.8); ok(K.openEdges(R)===0&&K.volume(R)>0,'relieve '+K.sizeOf(K.bbox(R.v)).map(x=>x.toFixed(1)));
 const star=[[0,1],[.6,-.8],[-1,.3],[1,.3],[-.6,-.8]]; const sm=K.shape('poly',[40,40,5],{pts:star}); ok(K.openEdges(sm)===0&&K.volume(sm)>2000,'polígono que se cruza: vol '+K.volume(sm).toFixed(0));
 const zz=K.writeZIP([{name:'a.stl',data:new Uint8Array(b)}]),zu=zz.buffer?zz.buffer.slice(zz.byteOffset,zz.byteOffset+zz.byteLength):zz; for(const [n,d] of [['1000000017',b],['sin nombre',zu],['modelo',new TextEncoder().encode('v 0 0 0\nv 9 0 0\nv 0 9 0\nv 0 0 9\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 1 4 3\n').buffer]]){const l=await K.readFile(n,d);ok(l.length===1&&l[0].open===0,'sin extensión: '+n)} ok(await K.readFile('foto.jpg',new TextEncoder().encode('no es un modelo').buffer).then(()=>false,()=>true),'rechaza lo que no es un modelo');
 // rendimiento con malla grande
 let big=K.shape('sphere',[100,100,100]); big=K.concat(Array.from({length:12},(_,i)=>K.transform(K.shape('sphere',[60,60,60]),I,[i*61,0,0]))); let t1=Date.now(); const g=K.bake([{mesh:big,R:I,c:[0,0,0]},{mesh:K.shape('cyl',[20,20,900]),R:K.rot([0,90,0]),c:[335,0,0],hole:true}]); console.log('malla',big.t.length/3,'triángulos: agujero en',Date.now()-t1,'ms, abiertas',K.openEdges(g));
})();

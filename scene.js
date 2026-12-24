/* scene.js — piezas de la escena: colores, textos, grupos, modelos de la biblioteca y cálculo.
   Una pieza es {id, t, s:[ancho,fondo,alto], c:[x,y,z] centro, r:[grados], hole, col, o:{…}, name}.
   Los grupos ('group') y modelos de la biblioteca ('gen') llevan k:[escala] en vez de s. */
(function (root) {
'use strict';
const K = root.K;
const COL = [
  ['amarillo', '#FFC81F'], ['naranja', '#FF7A1A'], ['rojo', '#E8302A'], ['rosa', '#FF8FBC'], ['fucsia', '#E0257F'], ['morado', '#7C45E0'], ['azul', '#1F6FEB'], ['celeste', '#4DBBF5'],
  ['turquesa', '#12A89D'], ['verde', '#2FA84F'], ['lima', '#A3D42B'], ['marrón', '#8A5A36'], ['madera', '#D9B38C'], ['blanco', '#F6F6F2'], ['gris', '#9AA3AB'], ['negro', '#2B3036'],
].map(([k, h], i) => ({ k, h, i }));
const colOf = k => COL.find(c => c.k === k) || COL[0];
const FONTS = {
  redonda: { n: 'Redonda', f: "'M PLUS Rounded 1c'", w: 800 }, gorda: { n: 'Gorda', f: "'Titan One'", w: 400 }, comic: { n: 'Cómic', f: "'Bangers'", w: 400 },
  cursiva: { n: 'Cursiva', f: "'Pacifico'", w: 400 }, cartel: { n: 'Cartel', f: "'Alfa Slab One'", w: 400 }, plantilla: { n: 'Plantilla', f: "'Black Ops One'", w: 400 }, pixel: { n: 'Píxel', f: "'Press Start 2P'", w: 400 },
};
let uid = 1; const nid = () => 'p' + (uid++) + Math.random().toString(36).slice(2, 5);

/* ── Textos: se dibujan en un lienzo y se calca su contorno ── */
const TX = new Map(); let cv = null;
const fontReady = new Set(), fontWait = new Map();
function useFont(f, txt) { // promesa que se cumple cuando la letra ha bajado (o ha fallado)
  const F = FONTS[f] || FONTS.redonda, k = f + '|' + [...new Set(txt)].sort().join(''); if (fontReady.has(k) || !root.document || !document.fonts) return null;
  if (!fontWait.has(k)) fontWait.set(k, Promise.race([document.fonts.load(`${F.w} 60px ${F.f}`, txt || 'A'), new Promise(r => setTimeout(r, 4000))]).catch(() => 0).then(() => { fontReady.add(k); for (const q of [...TX.keys()]) if (q.startsWith(f + '|')) TX.delete(q); }));
  return fontWait.get(k);
}
function textInfo(txt, f) {
  txt = String(txt === undefined || txt === '' ? ' ' : txt).slice(0, 60); const key = f + '|' + txt; let r = TX.get(key); if (r) return r;
  const F = FONTS[f] || FONTS.redonda, px = 150, L = txt.split('\n').slice(0, 5); cv = cv || document.createElement('canvas'); let x = cv.getContext('2d', { willReadFrequently: true });
  const font = `${F.w} ${px}px ${F.f}, 'M PLUS Rounded 1c', 'Arial Rounded MT Bold', system-ui, sans-serif`; x.font = font; const cap = x.measureText('H').actualBoundingBoxAscent || px * .72, lw = L.map(l => x.measureText(l).width), lh = px * 1.12;
  const w = Math.min(4000, Math.ceil(Math.max(...lw, 10) + px * .8)), h = Math.ceil(lh * L.length + px * .7); cv.width = w; cv.height = h; x = cv.getContext('2d', { willReadFrequently: true }); x.font = font; x.textAlign = 'center'; x.fillStyle = '#000'; L.forEach((l, i) => x.fillText(l, w / 2, px * 1.05 + lh * i));
  const D = x.getImageData(0, 0, w, h).data, a = new Float32Array(w * h); let x0 = w, x1 = 0, y0 = h, y1 = 0, ink = 0; for (let i = 0; i < a.length; i++) { a[i] = D[i * 4 + 3] / 255; if (a[i] > .5) { const X = i % w, Y = i / w | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; ink++; } }
  if (!ink) { r = { polys: null, w: 60, h: cap, cap }; TX.set(key, r); return r; }
  r = { polys: K.nest(K.trace(a, w, h, .5, .3)), w: x1 - x0 + 1, h: y1 - y0 + 1, cap, a, aw: w, ah: h, grow: new Map() }; TX.set(key, r); if (TX.size > 120) TX.delete(TX.keys().next().value); return r;
}
function textGrown(I, px) { const q = Math.round(px * 2) / 2; let p = I.grow.get(q); if (!p) { I.sdf = I.sdf || pad(I); const S = I.sdf; p = K.nest(K.trace(S.d, S.w, S.h, -q, .4)).map(o => ({ outer: o.outer, holes: [] })); I.grow.set(q, p); } return p; }
function pad(I) { const m = 90, w = I.aw + m * 2, h = I.ah + m * 2, a = new Float32Array(w * h); for (let y = 0; y < I.ah; y++) a.set(I.a.subarray(y * I.aw, (y + 1) * I.aw), (y + m) * w + m); return { d: K.sdf(a, w, h, .5), w, h }; }
/* Medidas en mm de un texto cuya mayúscula mide `cap` mm */
const T = {
  box(txt, f, cap) { const I = textInfo(txt, f), k = cap / I.cap; return [I.w * k, I.h * k]; },
  fit(txt, f, w, d, max) { const I = textInfo(txt, f), k = Math.min(w / I.w, d / I.h, (max || 1e9) / I.cap); return [I.w * k, I.h * k]; },
};

/* ── Mallas ── */
const MESH = new Map(), CACHE = new Map(); // archivos importados · mallas ya calculadas
const OPC = { holgura: .1 };
function leaf(n) {
  const o = n.t === 'brick' && n.o.c === undefined ? { ...n.o, c: OPC.holgura } : n.o || {}, key = keyOf(n); let m = CACHE.get(key); if (m) return m;
  if (n.t === 'mesh') m = K.shape('mesh', n.s, { mesh: MESH.get(o.ref) || K.shape('box', n.s) });
  else if (n.t === 'text') { const I = textInfo(o.txt, o.f || 'redonda'), hh = o.up ? n.s[2] : n.s[1], g = o.grow || 0, P = I.polys ? (g ? textGrown(I, g * I.h / Math.max(.5, hh - 2 * g)) : I.polys) : null; m = P ? K.shape('text', n.s, { polys: P, up: o.up }) : K.shape('box', [n.s[0], n.s[1], n.s[2]]); }
  else m = K.shape(n.t, n.s, o);
  if (n.mir && n.mir.some(x => x)) m = K.transform(m, [n.mir[0] ? -1 : 1, 0, 0, 0, n.mir[1] ? -1 : 1, 0, 0, 0, n.mir[2] ? -1 : 1], [0, 0, 0]);
  remember(key, m); return m;
}
function remember(k, m) { CACHE.set(k, m); if (CACHE.size > 420) CACHE.delete(CACHE.keys().next().value); }
const f3 = a => a.map(x => Math.round(x * 1e4) / 1e4);
function keyOf(n) {
  if (n.t === 'gen') return 'g|' + n.o.g + '|' + JSON.stringify(n.o.p) + '|' + (n.col || '');
  if (n.t === 'group') return 'G|' + n.kids.map(k => keyOf(k) + f3(k.c) + f3(k.r) + (k.hole ? 'h' : '') + k.col + (k.k ? f3(k.k) : '')).join('~');
  if (n.t === 'brick') return 'brick|' + JSON.stringify(K.brickOpts({ c: OPC.holgura, ...n.o }));
  return n.t + '|' + f3(n.s) + '|' + JSON.stringify(n.o || {}) + (n.mir ? n.mir.map(x => x ? 1 : 0) : '');
}
const isBox = n => n.t !== 'gen' && n.t !== 'group';
/* Grupos y modelos hechos con bloques: no se escalan, porque dejarían de encajar */
const fijo = n => n.t === 'gen' ? (root.LIB.find(l => l.id === n.o.g) || {}).cat === 'Bloques' : n.t === 'group' && n.kids.some(k => k.t === 'brick' || fijo(k));
/* Bloques que van a la rejilla de botones; las ruedas y los ejes se colocan libres */
const rejilla = n => n.t === 'brick' && !(K.TIPOS[n.o.kind] || {}).libre;
/* Árbol que entiende K.run */
function tree(n) {
  if (isBox(n)) return { mesh: leaf(n) };
  const kids = n.t === 'gen' ? genKids(n) : n.kids;
  return { key: keyOf(n), k: scaleOf(n), parts: parts(kids) };
}
const scaleOf = n => { const k = (n.k || [1, 1, 1]).slice(); if (n.mir) n.mir.forEach((x, i) => { if (x) k[i] *= -1; }); return k; };
const parts = kids => kids.map(k => ({ n: tree(k), R: K.rot(k.r), c: k.c, hole: !!k.hole, src: isBox(k) ? colOf(k.col).i : null }));
const GK = new Map();
function genKids(n) { const k = keyOf(n); let r = GK.get(k); if (!r) { const L = root.LIB.find(l => l.id === n.o.g); r = L ? L.make(full(L, n.o.p), T).map(place) : []; if (n.col) r.forEach(x => { if (!x.hole) x.col = n.col; }); GK.set(k, r); if (GK.size > 200) GK.delete(GK.keys().next().value); } return r; }
const full = (L, p) => { const r = {}; (L.params || []).forEach(q => { r[q.k] = p && p[q.k] !== undefined && p[q.k] !== '' ? p[q.k] : q.d; }); return r; };
function fontsIn(nodes) { const L = []; const go = n => { if (n.t === 'text') L.push([n.o.f || 'redonda', n.o.txt || '']); if (n.t === 'group') n.kids.forEach(go); if (n.t === 'gen') { const l = root.LIB.find(q => q.id === n.o.g); if (l) { const p = full(l, n.o.p); (l.params || []).forEach(q => { if (q.type === 'text') L.push([p[(l.params.find(z => z.type === 'font') || {}).k] || l.font || 'redonda', p[q.k] || '']); }); (l.texts || []).forEach(t => L.push(t)); } } }; nodes.forEach(go); return L; }
const loadFonts = nodes => { const w = fontsIn(nodes).map(([f, t]) => useFont(f, t)).filter(Boolean); return w.length ? Promise.all(w) : null; };

/* ── Colocar: `at` = [centro x, centro y, altura del punto más bajo] ya girada ── */
function bounds(n) { // caja en el mundo
  const m = meshNow(n), R = K.rot(n.r), v = m.v; let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
  for (let i = 0; i < v.length; i += 3) { const x = R[0] * v[i] + R[1] * v[i + 1] + R[2] * v[i + 2], y = R[3] * v[i] + R[4] * v[i + 1] + R[5] * v[i + 2], z = R[6] * v[i] + R[7] * v[i + 1] + R[8] * v[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z; }
  return [a + n.c[0], b + n.c[1], c + n.c[2], d + n.c[0], e + n.c[1], f + n.c[2]];
}
function place(q) {
  const n = { id: q.id || nid(), t: q.t || 'box', s: (q.s || [20, 20, 20]).map(x => Math.max(.2, +x || .2)), c: [0, 0, 0], r: (q.r || [0, 0, 0]).map(x => +x || 0), hole: !!q.hole, col: q.col || 'amarillo', o: q.o || {}, name: q.name };
  if (n.t === 'brick') n.s = K.brickSize(n.o); if (q.mir) n.mir = q.mir; if (q.k) n.k = q.k; if (q.kids) { n.kids = q.kids; } if (q.c) { n.c = q.c.slice(); return n; }
  const a = q.at || [0, 0, 0];
  if (!n.r.some(x => x)) { n.c = [a[0], a[1], a[2] + n.s[2] / 2]; return n; }
  const b = bounds(n); n.c = [a[0] - (b[0] + b[3]) / 2, a[1] - (b[1] + b[4]) / 2, a[2] - b[2]]; return n;
}
/* Malla disponible ya (los grupos pueden estar calculándose: entonces una caja aproximada) */
function meshNow(n) {
  if (isBox(n)) return leaf(n);
  const r = CACHE.get(keyOf(n)); if (r) return scaled(r, scaleOf(n), keyOf(n));
  const kids = n.t === 'gen' ? genKids(n) : n.kids, B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; kids.filter(k => !k.hole).forEach(k => { const b = bounds(k); for (let i = 0; i < 3; i++) { B[i] = Math.min(B[i], b[i]); B[i + 3] = Math.max(B[i + 3], b[i + 3]); } });
  return K.shape('box', [0, 1, 2].map(i => Math.max(.2, (B[i + 3] - B[i]) * Math.abs(scaleOf(n)[i]) || 10)));
}
const SC = new Map();
function scaled(r, k, key) { if (k.every(x => x === 1)) return r.mesh; const q = key + '*' + f3(k); let m = SC.get(q); if (!m) { m = K.transform(r.mesh, [k[0], 0, 0, 0, k[1], 0, 0, 0, k[2]], [0, 0, 0]); SC.set(q, m); if (SC.size > 60) SC.delete(SC.keys().next().value); } return m; }
const natural = n => { const r = CACHE.get(keyOf(n)); return r ? r.nat : K.sizeOf(K.bbox(meshNow({ ...n, k: [1, 1, 1] }).v)); };
const sizeNow = n => isBox(n) ? n.s : natural(n).map((x, i) => x * (n.k ? n.k[i] : 1));
/* Cambiar el tamaño de un bloque es cambiar cuántos botones tiene; o: opciones nuevas, que se ajustan a lo que admite su tipo */
function setBrick(n, o) { const q = K.brickOpts(o); n.o = { ...o, n: q.n, m: q.m, h: q.h }; n.s = K.brickSize(n.o); }
function setSize(n, s) {
  if (fijo(n)) return;
  if (n.t === 'brick') { const T = K.TIPOS[n.o.kind] || K.TIPOS.recto, k = n.o.x2 ? 2 : 1, g = T.libre ? 0 : .2, a = Math.round((s[0] / k + g) / 8) || 1, b = Math.round((s[1] / k + g) / 8) || 1, up = n.s[2] / k - n.o.h * 3.2; setBrick(n, { ...n.o, n: T.red && a === n.o.n ? b : a, m: b, h: n.o.kind === 'eje' ? 1 : Math.round((s[2] / k - up) / 3.2) || 1 }); }
  else if (isBox(n)) n.s = s.map(x => Math.max(.4, x)); else { const a = natural(n); n.k = s.map((x, i) => Math.max(.01, x / a[i])); }
}

/* ── Cálculo en segundo plano ── */
let W = null, seq = 0, noW = false; const wait = new Map();
function ask(q) {
  if (!W && !noW) { try { W = new Worker('worker.js'); W.onmessage = e => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.e ? p[1](new Error(e.data.e)) : p[0](e.data.r); }; W.onerror = () => { noW = true; W = null; for (const [, p] of wait) K.job(p[2]).then(p[0], p[1]); wait.clear(); }; } catch (e) { noW = true; } }
  if (noW) return new Promise(r => setTimeout(r)).then(() => K.job(q));
  return new Promise((ok, no) => { const id = ++seq; wait.set(id, [ok, no, q]); W.postMessage({ id, q }); });
}
const pend = new Map();
/* Calcula la malla de un grupo o modelo y la guarda */
function ensure(n) {
  if (isBox(n)) return null; const key = keyOf(n); if (CACHE.has(key)) return null; if (pend.has(key)) return pend.get(key);
  const p = Promise.resolve(loadFonts([n])).then(() => { GK.delete(key); const t = tree(n); t.k = [1, 1, 1]; return ask({ do: 'bake', tree: t }); }).then(r => { remember(key, r); pend.delete(key); }, e => { pend.delete(key); throw e; });
  pend.set(key, p); return p;
}
/* Pieza final: todo unido y con los agujeros hechos */
async function final(nodes, info) { const f = loadFonts(nodes); if (f) await f; return ask({ do: 'bake', tree: { parts: parts(nodes) }, info: info !== false }); }
/* Deshacer un grupo o modelo en piezas sueltas */
function explode(n) {
  const kids = n.t === 'gen' ? genKids(n) : n.kids, r = CACHE.get(keyOf(n)), off = r ? r.off : [0, 0, 0], k = scaleOf(n), R = K.rot(n.r), u = (Math.abs(k[0]) + Math.abs(k[1]) + Math.abs(k[2])) / 3;
  return kids.map(q => {
    const c = K.app(R, q.c.map((x, i) => (x - off[i]) * k[i])).map((x, i) => x + n.c[i]), m = JSON.parse(JSON.stringify(q)); m.id = nid(); m.c = c; m.r = K.euler(K.mul(R, K.rot(q.r)));
    const Q = K.rot(q.r).map(Math.abs), kk = [0, 1, 2].map(i => Q[i] * Math.abs(k[0]) + Q[3 + i] * Math.abs(k[1]) + Q[6 + i] * Math.abs(k[2])), tot = [0, 1, 2].map(i => Q[i] + Q[3 + i] + Q[6 + i]), ks = kk.map((x, i) => x / tot[i]);
    if (m.t === 'brick') { /* los bloques no se escalan: dejarían de encajar */ } else if (isBox(m)) { m.s = m.s.map((x, i) => x * ks[i]); m.o = scaleOpts(m.o, u); } else m.k = (m.k || [1, 1, 1]).map((x, i) => x * ks[i]); if (n.hole) m.hole = true; return m;
  });
}
/* Las medidas en mm que no son tamaño (paredes, radios…) también se escalan */
function scaleOpts(o, u) { const r = { ...o }; for (const k of ['r', 'g', 'b', 'hole', 'floor', 'rnd', 'grow']) if (typeof r[k] === 'number') r[k] = Math.round(r[k] * u * 1000) / 1000; return r; }
/* Agrupar piezas */
function group(nodes) {
  const B = boundsAll(nodes.filter(n => !n.hole).length ? nodes.filter(n => !n.hole) : nodes), c = [0, 1, 2].map(i => (B[i] + B[i + 3]) / 2);
  return { id: nid(), t: 'group', k: [1, 1, 1], c, r: [0, 0, 0], hole: nodes.every(n => n.hole), col: null, o: {}, name: 'Grupo', kids: nodes.map(n => { const k = JSON.parse(JSON.stringify(n)); k.c = k.c.map((x, i) => x - c[i]); if (nodes.every(q => q.hole)) k.hole = false; return k; }) };
}
function boundsAll(L) { const B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; L.forEach(n => { const b = bounds(n); for (let i = 0; i < 3; i++) { B[i] = Math.min(B[i], b[i]); B[i + 3] = Math.max(B[i + 3], b[i + 3]); } }); return L.length ? B : [0, 0, 0, 0, 0, 0]; }

root.S = { get conWorker() { return !!W; }, OPC, COL, colOf, FONTS, nid, textInfo, T, useFont, loadFonts, MESH, CACHE, leaf, keyOf, isBox, fijo, rejilla, setBrick, tree, parts, genKids, full, place, bounds, boundsAll, meshNow, natural, sizeNow, setSize, ask, ensure, final, explode, group, scaleOpts, scaleOf };
})(self);

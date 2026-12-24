/* app.js — estado, historial, vista 3D y movimiento de piezas con el dedo o el ratón */
(function () {
'use strict';
const { K, S, View, V3 } = self;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ico = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const mm = (x, d) => (Math.round(x * 10 ** (d === undefined ? 1 : d)) / 10 ** (d === undefined ? 1 : d)).toLocaleString('es-ES', { maximumFractionDigits: d === undefined ? 1 : d });
const LIM = 120;

const A = self.App = {
  $, $$, esc, ico, mm, LIM, nodes: [], sel: new Set(), tab: 'buscar', name: '', saved: null, hist: [], at: -1, fin: false,
  pref: { snap: 1, col: 'azul', holgura: .1 }, on: {}, view: null, small: () => innerWidth < 1000,
};
A.listen = (e, f) => (A.on[e] = A.on[e] || []).push(f);
A.emit = (e, x) => (A.on[e] || []).forEach(f => f(x));
const LS = { get(k, d) { try { const v = localStorage.getItem('tj.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('tj.' + k, JSON.stringify(v)); } catch (e) { /* sin sitio o sin permiso */ } } };
A.LS = LS;

/* ── Avisos ── */
let tt = 0;
A.toast = (msg, act) => { const t = $('#toast'), d = document.createElement('div'); d.textContent = msg; if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { act[1](); d.remove(); }; d.append(b); } t.replaceChildren(d); clearTimeout(tt); tt = setTimeout(() => d.remove(), act ? 7000 : 4200); };
let nb = 0; A.busy = p => { nb++; const s = setTimeout(() => { if (nb) $('#busy').hidden = false; }, 160); return Promise.resolve(p).finally(() => { nb--; clearTimeout(s); if (!nb) $('#busy').hidden = true; }); };

/* ── Diálogo ── */
A.dialog = (title, html, after) => { const d = $('#dlg'); d.innerHTML = `<div class="dl"><header><h2>${esc(title)}</h2><button class="ic" data-x aria-label="Cerrar">${ico('x')}</button></header>${html}</div>`; d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); }; d.onclose = () => { d.innerHTML = ''; A.emit('dlg'); }; if (!d.open) d.showModal(); if (after) after(d); return d; };

/* ── Historial ── */
A.json = () => JSON.stringify(A.nodes);
A.commit = () => { const s = A.json(); if (A.hist[A.at] === s) return; A.hist.length = A.at + 1; A.hist.push(s); if (A.hist.length > 90) A.hist.shift(); A.at = A.hist.length - 1; LS.set('ahora', { nodes: s.length < 1.5e6 && !s.includes('"t":"mesh"') ? A.nodes : [], name: A.name }); hb(); A.emit('change'); };
const hb = () => { $('#b-undo').disabled = A.at < 1; $('#b-redo').disabled = A.at >= A.hist.length - 1; };
A.go = d => { const i = A.at + d; if (i < 0 || i >= A.hist.length) return; A.at = i; A.nodes = JSON.parse(A.hist[i]); A.sel = new Set([...A.sel].filter(id => A.nodes.some(n => n.id === id))); hb(); A.sync(); A.emit('sel'); A.emit('change'); };
A.load = (nodes, o) => { o = o || {}; A.nodes = nodes; A.sel = new Set(o.sel || []); if (o.name !== undefined) A.name = o.name; if (o.fresh) A.saved = null; A.fin = false; A.commit(); A.sync(); A.emit('sel'); };

/* ── De piezas a vista ── */
const GEO = new WeakMap(), live = [];
A.geo = mesh => { let g = GEO.get(mesh); if (!g) { g = A.view.geo(mesh); GEO.set(mesh, g); live.push(g); if (live.length > 260) A.view.free(live.shift()); } return g; };
const floor = new Map(); // altura que hay que conservar mientras se recalcula una pieza
A.keepFloor = n => { if (!floor.has(n.id)) floor.set(n.id, S.bounds(n)[2]); };
const kicked = new Set();
function kick(n) {
  const key = S.keyOf(n); if (kicked.has(key)) return; kicked.add(key);
  A.busy(S.ensure(n)).then(() => { kicked.delete(key); for (const q of A.nodes) settle(q); A.sync(); A.emit('ready'); }, e => { kicked.delete(key); console.error(e); A.toast('No he podido calcular esta pieza. Prueba a cambiar alguna medida.'); });
}
function settle(n) {
  if (S.isBox(n)) return; const key = S.keyOf(n), r = S.CACHE.get(key); if (!r) return;
  if (n.t === 'group' && r.off.some(x => Math.abs(x) > 1e-3)) { const k = S.scaleOf(n), d = K.app(K.rot(n.r), r.off.map((x, i) => x * k[i])); n.kids.forEach(q => { q.c = q.c.map((x, i) => x - r.off[i]); }); n.c = n.c.map((x, i) => x + d[i]); S.CACHE.set(S.keyOf(n), { ...r, off: [0, 0, 0] }); if (A.hist[A.at]) A.hist[A.at] = A.json(); }
  if (floor.has(n.id)) { const z = floor.get(n.id); floor.delete(n.id); n.c[2] += z - S.bounds(n)[2]; if (A.hist[A.at]) A.hist[A.at] = A.json(); }
}
A.items = nodes => nodes.map(n => { const box = S.isBox(n), pend = !box && !S.CACHE.has(S.keyOf(n)); if (pend) kick(n); return { id: n.id, g: A.geo(S.meshNow(n)), R: K.rot(n.r), c: n.c, col: box || pend ? S.colOf(n.col).h : null, hole: n.hole || pend, sel: A.sel.has(n.id) }; });
A.single = null; // pieza única que se enseña en Buscar e Imprimir: {mesh, c}
A.sync = () => {
  const v = A.view; if (!v || v.dead) return;
  if (A.tab === 'crear' && !A.fin) { const f = S.loadFonts(A.nodes); if (f) f.then(() => A.sync()); v.set(A.items(A.nodes)); v.lines = A.drag && A.drag.quiet ? [] : boxLines(); }
  else { v.lines = []; v.set(A.single ? [{ id: 'x', g: A.geo(A.single.mesh), c: A.single.c || [0, 0, 0] }] : []); }
  handles();
};
A.setSingle = (mesh, c, anim) => { A.single = mesh ? { mesh, c } : null; if (A.view.dead) return; A.sync(); if (mesh && anim) { const b = K.bbox(mesh.v); A.view.print(b[5] + (c ? c[2] : 0), 1300); } else { A.view.clip = 999; A.view.anim = null; A.view.glow = false; A.view.draw(); } };
A.toggleFin = async on => { A.fin = on === undefined ? !A.fin : on; $('#b-fin').setAttribute('aria-pressed', A.fin); if (A.fin) { try { const r = await A.busy(S.final(A.nodes, false)); if (A.fin && A.tab === 'crear') A.setSingle(r.mesh.t.length ? r.mesh : null, r.off); } catch (e) { A.fin = false; $('#b-fin').setAttribute('aria-pressed', false); A.toast('No he podido unir las piezas.'); A.sync(); } } else { A.single = null; A.sync(); } };

/* ── Pestañas ── */
const TABS = ['buscar', 'crear', 'imprimir'];
A.show = (tab, quiet) => {
  if (!TABS.includes(tab)) tab = 'buscar'; const was = A.tab; A.tab = tab; $('#app').dataset.tab = tab;
  TABS.forEach(t => { $('#p-' + t).hidden = t !== tab; $('#tab-' + t).setAttribute('aria-selected', t === tab); $('#tab-' + t).tabIndex = t === tab ? 0 : -1; });
  if (A.fin) { A.fin = false; $('#b-fin').setAttribute('aria-pressed', false); }
  if (location.hash.slice(1) !== tab && !quiet) location.hash = tab;
  if (!A.view.dead) { A.view.clip = 999; A.view.anim = null; A.view.glow = false; A.view.over = false; }
  A.single = null; frame(was !== tab); A.emit('tab', tab); A.sync();
};
/* Encuadre: el cubo de 120 mm entero, dejando sitio a lo que tapa el panel */
function frame(move) {
  const v = A.view; if (!v || v.dead) return; const w = v.c.clientWidth || 600, h = v.c.clientHeight || 500, as = w / h, small = A.small(), b = A.tab === 'buscar' ? (small ? 112 : 128) : A.tab === 'crear' ? (small ? 24 : $('#ai').offsetHeight ? Math.max(150, $('#ai').offsetHeight + 30) : 40) : small ? 84 : 92, t = small ? 6 : 16;
  v.shift = [0, -(b - t) / h]; const tv = Math.tan(v.fov(as) / 2), g = { t: [0, 0, 54], yaw: -.6, pit: .44, d: Math.max(97 * h / (tv * Math.max(120, h - b - t)), 90 * h / (tv * .94 * w)) }; v.home = g; if (move) v.go(g); else v.draw();
}
A.frame = frame;

/* ── Caja y tiradores de la pieza elegida ── */
const E = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const corner = (n, x, y, z) => { const s = S.sizeNow(n); return V3.add(n.c, K.app(K.rot(n.r), [x * s[0] / 2, y * s[1] / 2, z * s[2] / 2]), 1); };
function boxLines() {
  const L = [], c = A.view.night ? [.6, .84, 1, 1] : [.05, .15, .22, .9];
  for (const n of A.picked()) { const P = []; for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) P.push(corner(n, x, y, z)); for (const [a, b] of E) L.push({ a: P[a], b: P[b], c, w: 1.8, top: true }); }
  return L;
}
A.picked = () => A.nodes.filter(n => A.sel.has(n.id));
const HS = [['x', 'estirar', 'Cambiar el ancho'], ['y', 'estirar', 'Cambiar el fondo'], ['z', 'estirar', 'Cambiar el alto'], ['u', 'estirar', 'Cambiar el tamaño'], ['lift', 'subir', 'Subir o bajar'], ['rot', 'girar', 'Girar']];
let hs = null, cotas = null;
function handles() {
  const o = $('#ov'); if (!hs) { o.innerHTML = HS.map(([k, i, l]) => `<div class="h${i === 'estirar' ? '' : ' r'}" data-h="${k}" title="${l}" hidden>${ico(i)}</div>`).join('') + '<div class="cota" hidden></div>'.repeat(3); hs = {}; $$('.h', o).forEach(e => { hs[e.dataset.h] = e; e.addEventListener('pointerdown', grab); }); cotas = $$('.cota', o); }
  place();
}
/* Los tiradores van por fuera de la pieza, para que se pueda agarrar aunque sea pequeña */
function place() {
  if (!hs) return; const v = A.view, P = A.tab === 'crear' && !A.fin ? A.picked() : [], n = P.length === 1 ? P[0] : null, dr = A.drag && A.drag.k;
  for (const k in hs) hs[k].hidden = true; cotas.forEach(e => { e.hidden = true; }); if (!n || dr === 'move') return;
  const R = K.rot(n.r), eye = v.eye(), sd = A.side = [0, 1, 2].map(i => V3.dot([R[i], R[3 + i], R[6 + i]], V3.sub(eye, n.c)) >= 0 ? 1 : -1), s = S.sizeNow(n), b = S.bounds(n), br = isBrick(n), fx = S.fijo(n), lock = fx || (A.lock(n) && !br), c = v.project(n.c); if (!c) return;
  const put = (e, x, y) => { e.hidden = false; e.style.left = x + 'px'; e.style.top = y + 'px'; }, dirPx = (p, d) => { const a = v.project(p), q = v.project(V3.add(p, d, 5)); if (!a || !q) return null; const l = Math.hypot(q[0] - a[0], q[1] - a[1]); return l > 1 ? [(q[0] - a[0]) / l, (q[1] - a[1]) / l] : null; };
  const away = (a, k) => { const l = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1; return [a[0] + (a[0] - c[0]) / l * k, a[1] + (a[1] - c[1]) / l * k]; }, lab = [], txt = i => br ? (i === 2 ? mm(n.o.h * placa(n)) + ' mm' : (q => q + (q > 1 ? ' botones' : ' botón'))(i ? n.o.m : n.o.n)) : mm(s[i]) + ' mm', over = i => b[i + 3] - b[i] > LIM + .01;
  [0, 1, 2].forEach(i => {
    const k = 'xyz'[i], f = i === 2 ? corner(n, 0, 0, 1) : corner(n, i ? 0 : sd[0], i ? sd[1] : 0, -.98), d = [R[i], R[3 + i], R[6 + i]].map(q => q * (i === 2 ? 1 : sd[i])), p = v.project(f), u = p && dirPx(f, d); if (!u) return; const x = p[0] + u[0] * 25, y = p[1] + u[1] * 25;
    if (!lock && (!dr || dr === k)) { put(hs[k], x, y); hs[k].querySelector('svg').style.rotate = Math.atan2(u[1], u[0]) + 'rad'; } if ((!dr && i < 2) || dr === k || dr === 'u') lab.push([x + u[0] * (lock ? 8 : 40 + (Math.abs(u[0]) > .5 ? 16 : 0)), y + u[1] * (lock ? 8 : 40), txt(i), over(i)]);
  });
  if (!br && !fx && (!dr || dr === 'u')) { const p = v.project(corner(n, -sd[0], sd[1], 1)); if (p) { const [x, y] = away(p, 26); put(hs.u, x, y); hs.u.querySelector('svg').style.rotate = Math.atan2(y - c[1], x - c[0]) + 'rad'; } }
  if (!dr || dr === 'lift') { const p = v.project([(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[5]]); if (p) { const y = Math.max(28, p[1] - (lock ? 34 : 74)); put(hs.lift, p[0], y); if (dr) lab.push([p[0] + 72, y, 'a ' + mm(b[2]) + ' mm']); } }
  if (!dr || dr === 'rot') { const p = v.project(corner(n, sd[0], sd[1], -1)); if (p) { const [x, y] = away(p, 38); put(hs.rot, x, y); if (dr) lab.push([c[0], c[1], mm(n.r[2], 0) + '°']); } }
  for (const k in hs) hs[k].classList.toggle('on', dr === k); lab.forEach((l, i) => { const e = cotas[i]; if (!e) return; put(e, l[0], l[1]); e.textContent = l[2]; e.classList.toggle('mal', !!l[3]); });
}

/* ── Ajuste a la rejilla ── */
const snap = (x, s) => s ? Math.round(x / s) * s : x;
const isBrick = S.rejilla, paso = n => n.o.x2 ? 16 : 8, placa = n => n.o.x2 ? 6.4 : 3.2;
/* Centros de los cuadros que pisa un bloque, con su giro */
const pisa = n => { const a = Math.round(n.r[2] / 90) * Math.PI / 2, C = Math.round(Math.cos(a)), Q = Math.round(Math.sin(a)); return K.brickCells(n.o).map(([x, y]) => [x * C - y * Q, x * Q + y * C]); };
/* Los bloques van a la rejilla de botones y se apilan sobre lo que tengan debajo */
A.brickPlace = (n, x, y, skip) => {
  const q = Math.abs(Math.round(n.r[2] / 90)) % 2, w = q ? n.o.m : n.o.n, d = q ? n.o.n : n.o.m, u = paso(n), mio = pisa(n); let X = w % 2 ? Math.floor(x / u) * u + u / 2 : Math.round(x / u) * u, Y = d % 2 ? Math.floor(y / u) * u + u / 2 : Math.round(y / u) * u, z = 0, base = null;
  for (const m of A.nodes) {
    if (m === n || skip && skip.has(m.id) || !isBrick(m)) continue; const p = Math.abs(Math.round(m.r[2] / 90)) % 2, v = paso(m), mw = (p ? m.o.m : m.o.n) * v, md = (p ? m.o.n : m.o.m) * v; if (Math.abs(m.c[0] - X) >= (mw + w * u) / 2 - .5 || Math.abs(m.c[1] - Y) >= (md + d * u) / 2 - .5) continue;
    const suyo = pisa(m), R = (u + v) / 2 - .5; if (!mio.some(a => suyo.some(b => Math.abs(a[0] + X - b[0] - m.c[0]) < R && Math.abs(a[1] + Y - b[1] - m.c[1]) < R))) continue;
    const t = m.c[2] - m.s[2] / 2 + m.o.h * placa(m); if (t > z) { z = t; const uno = m.o.kind === 'cono' && m.o.n === 2; base = [m.c[0] + (uno ? 0 : suyo[0][0]), m.c[1] + (uno ? 0 : suyo[0][1]), v]; }
  }
  if (base && base[2] === u) { const f = (a, b) => ((b - a) % u + u * 1.5) % u - u / 2; X += f(X + mio[0][0], base[0]); Y += f(Y + mio[0][1], base[1]); } // sobre un cono, al centro
  n.c = [X, Y, Math.round(z / 3.2) * 3.2 + n.s[2] / 2];
};

/* ── Arrastres ── */
A.drag = null;
function grab(e) {
  if (e.button) return; e.preventDefault(); e.stopPropagation(); const n = A.picked()[0]; if (!n) return; const k = e.currentTarget.dataset.h, r = $('#stage').getBoundingClientRect();
  start({ k, n, el: e.currentTarget, id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, c: n.c.slice(), s: S.sizeNow(n).slice(), r: n.r.slice(), side: A.side.slice(), b: S.bounds(n) }, e);
}
function start(d, e) { A.drag = d; d.quiet = d.k === 'move'; try { (d.el || $('#gl')).setPointerCapture(e.pointerId); } catch (x) { /* ya suelto */ } A.sync(); }
function moveTo(e) {
  const d = A.drag, r = $('#stage').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, v = A.view, fino = e.altKey ? .1 : A.pref.snap, n = d.n;
  if (d.k === 'move') {
    const p = v.onPlane(x, y, d.p, [0, 0, 1]); if (!p) return; const dx = p[0] - d.p[0], dy = p[1] - d.p[1];
    if (Math.hypot(p[0], p[1]) > 260) return;
    if (d.list.length === 1 && isBrick(d.list[0].n)) A.brickPlace(d.list[0].n, d.list[0].c[0] + dx, d.list[0].c[1] + dy);
    else { const st = d.list.some(q => isBrick(q.n)) ? 8 : fino, f = d.list[0], b = f.b, ox = snap(b[0] + dx, st) - b[0], oy = snap(b[1] + dy, st) - b[1]; for (const q of d.list) { q.n.c[0] = q.c[0] + (st === 8 ? snap(dx, 8) : ox); q.n.c[1] = q.c[1] + (st === 8 ? snap(dy, 8) : oy); } }
  } else if (d.k === 'rot') {
    const P = [d.c[0], d.c[1], d.b[2]], a = v.onPlane(d.x, d.y, P, [0, 0, 1]), b = v.onPlane(x, y, P, [0, 0, 1]); if (!a || !b) return; let g = (Math.atan2(b[1] - P[1], b[0] - P[0]) - Math.atan2(a[1] - P[1], a[0] - P[0])) * 180 / Math.PI;
    const st = isBrick(n) ? 90 : e.altKey ? 1 : 15; g = Math.round(g / st) * st; n.r = K.euler(K.mul(K.rot([0, 0, g]), K.rot(d.r))); if (isBrick(n)) A.brickPlace(n, d.c[0], d.c[1]);
  } else {
    const ax = d.k === 'x' ? 0 : d.k === 'y' ? 1 : 2, R = K.rot(d.r), dir = d.k === 'lift' ? [0, 0, 1] : [R[ax], R[3 + ax], R[6 + ax]].map(q => q * d.side[ax]);
    if (d.k === 'u') { const c = d.cp || (d.cp = v.project(d.c)), q = Math.hypot(x - c[0], y - c[1]) / (Math.hypot(d.x - c[0], d.y - c[1]) || 1), mx = Math.max(...d.s), f = Math.max(.02, snap(mx * q, fino) / mx); A.resize(n, d.s.map(s => s * f), d); }
    else {
      const p0 = v.project(d.k === 'lift' ? d.c : corner({ ...n, c: d.c, r: d.r }, 0, 0, 0)), p1 = v.project(V3.add(d.c, dir, 10)); if (!p0 || !p1) return; const ux = p1[0] - p0[0], uy = p1[1] - p0[1], L2 = ux * ux + uy * uy; if (L2 < 9) return; const t = ((x - d.x) * ux + (y - d.y) * uy) / L2 * 10;
      if (d.k === 'lift') { const st = isBrick(n) ? 3.2 : fino; n.c[2] = d.c[2] + Math.max(snap(d.b[2] + t, st), 0) - d.b[2]; }
      else { const s = d.s.slice(), z = Math.max(isBrick(n) ? 1 : .8, isBrick(n) ? d.s[ax] + t : snap(d.s[ax] + t, fino) || .8); if (A.lock(n) && !isBrick(n)) A.resize(n, d.s.map(q => q * z / d.s[ax]), d); else { s[ax] = z; A.resize(n, s, d, ax); } }
    }
  }
  A.sync(); A.emit('live');
}
/* Cambia el tamaño dejando fijo el lado contrario (ax) o la base */
A.resize = (n, s, d, ax) => {
  const old = d.s; S.setSize(n, s); const z = S.sizeNow(n), R = K.rot(d.r);
  if (ax !== undefined) { const k = (z[ax] - old[ax]) / 2 * d.side[ax]; n.c = d.c.map((c, i) => c + R[i * 3 + ax] * k); }
  else { n.c = d.c.slice(); n.c[2] += d.b[2] - S.bounds(n)[2]; }
};
A.lock = n => n.lock !== undefined ? n.lock : n.t === 'text' || n.t === 'gen' || n.t === 'mesh' || n.t === 'group';

/* Dedo o ratón sobre el lienzo */
const pts = new Map(); let ori = null;
function down(e) {
  const c = $('#gl'); c.focus({ preventScroll: true }); try { c.setPointerCapture(e.pointerId); } catch (x) { /* nada */ } pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { if (A.drag && A.drag.k === 'move') cancel(); ori = { two: true, ...span() }; return; }
  const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, hit = A.tab === 'crear' && !A.fin && e.button === 0 ? A.view.pick(x, y) : null, n = hit && A.nodes.find(q => q.id === hit.id), touch = e.pointerType === 'touch';
  ori = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, n, multi: e.shiftKey || e.ctrlKey || e.metaKey, pan: e.button === 1 || (e.button === 0 && e.shiftKey && !n), hit, can: n && (!touch || A.sel.has(n.id)) };
}
const span = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 }; };
function move(e) {
  if (A.drag) { if (A.drag.id === undefined || A.drag.id === e.pointerId) moveTo(e); return; }
  if (!pts.has(e.pointerId) || !ori) { if (e.pointerType === 'mouse' && A.tab === 'crear' && !A.fin) hover(e); return; }
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (ori.two) { if (pts.size < 2) return; const s = span(); A.view.zoom(ori.d / (s.d || 1)); A.view.pan(s.mx - ori.mx, s.my - ori.my); Object.assign(ori, s); return; }
  if (!ori.moved && Math.hypot(e.clientX - ori.sx, e.clientY - ori.sy) < (e.pointerType === 'touch' ? 9 : 4)) return;
  if (!ori.moved) { ori.moved = true; if (ori.can && !ori.pan) { if (!A.sel.has(ori.n.id)) { A.select([ori.n.id], ori.multi); } const list = A.picked().map(n => ({ n, c: n.c.slice(), b: S.bounds(n) })).sort((a, b) => (b.n === ori.n) - (a.n === ori.n)); start({ k: 'move', id: e.pointerId, p: ori.hit.p, list, n: ori.n }, e); $('#gl').classList.add('mov'); moveTo(e); return; } $('#gl').classList.add('gira'); }
  const dx = e.clientX - ori.x, dy = e.clientY - ori.y; ori.x = e.clientX; ori.y = e.clientY; ori.pan ? A.view.pan(dx, dy) : A.view.orbit(dx, dy);
}
let hv = 0; function hover(e) { if (hv) return; hv = requestAnimationFrame(() => { hv = 0; if (A.drag || !A.view.V) return; const r = $('#gl').getBoundingClientRect(), h = A.view.pick(e.clientX - r.left, e.clientY - r.top); $('#gl').classList.toggle('mov', !!h); }); }
function cancel() { const d = A.drag; if (!d) return; A.drag = null; if (d.list) d.list.forEach(q => { q.n.c = q.c; }); A.sync(); }
function up(e) {
  pts.delete(e.pointerId); $('#gl').classList.remove('gira', 'mov');
  if (A.drag) { if (A.drag.id !== undefined && A.drag.id !== e.pointerId) return; const nuevo = A.drag.fresh; A.drag = null; ori = null; A.commit(); A.sync(); A.emit('live', true); if (nuevo) A.emit('sel'); return; }
  if (ori && !ori.two && !ori.moved && A.tab === 'crear' && !A.fin && e.type === 'pointerup') { if (ori.n) A.select([ori.n.id], ori.multi); else if (!ori.multi) A.select([]); }
  if (pts.size === 0) ori = null; else if (ori && ori.two) { const [p] = [...pts.values()]; ori = { x: p[0], y: p[1], sx: p[0], sy: p[1], moved: true, pan: false }; }
}
A.select = (ids, add) => { if (add) { ids.forEach(i => A.sel.has(i) ? A.sel.delete(i) : A.sel.add(i)); } else A.sel = new Set(ids); A.sync(); A.emit('sel'); };

/* ── Añadir, borrar, duplicar… ── */
A.free = (w, d) => { // hueco libre más cercano al centro
  const B = A.nodes.filter(n => !n.hole).map(S.bounds), ok = (x, y) => B.every(b => x + w / 2 + 2 <= b[0] || x - w / 2 - 2 >= b[3] || y + d / 2 + 2 <= b[1] || y - d / 2 - 2 >= b[4]); let best = [0, 0], bd = Infinity;
  for (let x = -60 + w / 2; x <= 60 - w / 2 + .01; x += 4) for (let y = -60 + d / 2; y <= 60 - d / 2 + .01; y += 4) { const q = Math.hypot(x, y); if (q < bd && ok(x, y)) { bd = q; best = [x, y]; } } if (ok(0, 0)) best = [0, 0]; return best.map(Math.round);
};
A.add = (n, at) => { if (isBrick(n)) { n.s = K.brickSize(n.o); A.brickPlace(n, at ? at[0] : 0, at ? at[1] : 0); if (!at) { const b = A.nodes.filter(isBrick); if (b.length) { const p = A.free(n.s[0], n.s[1]); A.brickPlace(n, p[0], p[1]); } } } else { const s = S.sizeNow(n), p = at || A.free(s[0], s[1]); n.c = [p[0], p[1], s[2] / 2]; } A.nodes.push(n); if (!S.isBox(n)) A.keepFloor(n); A.sel = new Set([n.id]); return n; };
A.remove = () => { if (!A.sel.size) return; A.nodes = A.nodes.filter(n => !A.sel.has(n.id)); A.sel = new Set(); A.commit(); A.sync(); A.emit('sel'); };
A.dup = () => { const L = A.picked(); if (!L.length) return; const N = L.map(n => { const m = JSON.parse(JSON.stringify(n)); m.id = S.nid(); return m; }), b = S.boundsAll(L), w = b[3] - b[0]; if (N.length === 1 && isBrick(N[0])) { A.nodes.push(N[0]); A.brickPlace(N[0], N[0].c[0], N[0].c[1]); } else { const dx = b[3] + w + 3 <= 60 ? w + 3 : b[0] - w - 3 >= -60 ? -w - 3 : 8; N.forEach(n => { n.c[0] += N.some(isBrick) ? Math.ceil(dx / 8) * 8 : dx; }); A.nodes.push(...N); } A.sel = new Set(N.map(n => n.id)); A.commit(); A.sync(); A.emit('sel'); };
A.group = () => { const L = A.picked(); if (L.length < 2) return; const g = S.group(L); A.nodes = A.nodes.filter(n => !A.sel.has(n.id)); A.nodes.push(g); A.sel = new Set([g.id]); A.commit(); A.sync(); A.emit('sel'); };
A.ungroup = async () => { const n = A.picked()[0]; if (!n || S.isBox(n)) return; await S.ensure(n); const L = S.explode(n); A.nodes = A.nodes.filter(q => q !== n); A.nodes.push(...L); A.sel = new Set(L.map(q => q.id)); A.commit(); A.sync(); A.emit('sel'); };
A.toBed = L => { L.forEach(n => { n.c[2] -= S.bounds(n)[2]; }); };
A.center = L => { const b = S.boundsAll(L), x = (b[0] + b[3]) / 2, y = (b[1] + b[4]) / 2; let ox = -x, oy = -y; if (L.some(isBrick)) { ox = Math.round(ox / 8) * 8; oy = Math.round(oy / 8) * 8; } L.forEach(n => { n.c[0] += ox; n.c[1] += oy; }); };
A.edit = f => { const L = A.picked(); if (!L.length) return; f(L); A.commit(); A.sync(); A.emit('sel'); };
/* Mover, girar y escalar todo a la vez */
A.spinAll = R => { const b = S.boundsAll(A.nodes), p = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2); A.nodes.forEach(n => { n.c = V3.add(p, K.app(R, V3.sub(n.c, p)), 1); n.r = K.euler(K.mul(R, K.rot(n.r))); }); A.toBed0(); };
A.scaleAll = f => { const b = S.boundsAll(A.nodes), p = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[2]]; A.nodes.forEach(n => { n.c = p.map((q, i) => q + (n.c[i] - q) * f); if (n.t === 'brick' || S.fijo(n)) return; if (S.isBox(n)) { n.s = n.s.map(x => x * f); n.o = S.scaleOpts(n.o || {}, f); } else n.k = n.k.map(x => x * f); }); };
A.toBed0 = () => { const b = S.boundsAll(A.nodes), d = [-(b[0] + b[3]) / 2, -(b[1] + b[4]) / 2, -b[2]]; A.nodes.forEach(n => { n.c = n.c.map((x, i) => x + d[i]); }); };

/* ── Teclado ── */
function keys(e) {
  if (e.target.closest('input,textarea,select,dialog') || A.tab !== 'crear') return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (c && k === 'z') { e.preventDefault(); A.go(e.shiftKey ? 1 : -1); } else if (c && k === 'y') { e.preventDefault(); A.go(1); } else if (c && k === 'd') { e.preventDefault(); A.dup(); } else if (c && k === 'g') { e.preventDefault(); e.shiftKey ? A.ungroup() : A.group(); } else if (c && k === 'a') { e.preventDefault(); A.select(A.nodes.map(n => n.id)); }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); A.remove(); } else if (k === 'escape') A.select([]);
  else if (k.startsWith('arrow') && A.sel.size && !e.target.closest('[role=tab]')) { e.preventDefault(); const br = A.picked().some(isBrick), s = br ? 8 : e.shiftKey ? 10 : 1, d = { arrowleft: [-s, 0], arrowright: [s, 0], arrowup: [0, s], arrowdown: [0, -s] }[k]; A.edit(L => L.forEach(n => { n.c[0] += d[0]; n.c[1] += d[1]; })); }
}

/* ── Arranque ── */
A.start = () => {
  const c = $('#gl'); let v; try { v = new View(c); } catch (e) { console.error(e); v = { dead: true, set() {}, draw() {}, go() {}, geo: m => ({ mesh: m }), free() {}, project: () => null, cbs: [], home: null, zoom() {}, orbit() {}, pan() {}, print() {}, c }; } A.view = v; $('#nogl').hidden = !v.dead;
  Object.assign(A.pref, LS.get('pref', {})); S.OPC.holgura = A.pref.holgura; A.savePref = () => { S.OPC.holgura = A.pref.holgura; LS.set('pref', A.pref); };
  v.quiet = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (!v.dead) { v.palette(S.COL.map(q => [1, 3, 5].map(i => parseInt(q.h.substr(i, 2), 16) / 255))); v.cbs.push(place); }
  const theme = () => { const t = document.documentElement.dataset.theme, n = t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; if (v.night !== n && !v.dead) { v.night = n; v.cubeCol = n ? [.75, .9, 1, .7] : [1, 1, 1, .9]; v.bedTexture(); A.sync(); } }; theme(); new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!v.dead) { v.bedTexture(); v.draw(); } });
  c.addEventListener('pointerdown', down); $('#stage').addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) $('#stage').addEventListener(t, up); c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('wheel', e => { e.preventDefault(); v.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022)); }, { passive: false });
  document.addEventListener('keydown', keys);
  const ir = t => t === 'imprimir' && A.tab === 'buscar' && A.fromSearch() ? A.take(t) : A.show(t);
  TABS.forEach((t, i) => { const b = $('#tab-' + t); b.onclick = () => ir(t); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = TABS[(i + d + 3) % 3]; ir(n); $('#tab-' + n).focus(); } }; });
  addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== A.tab) A.show(t); });
  $('#b-undo').onclick = () => A.go(-1); $('#b-redo').onclick = () => A.go(1); $('#b-fin').onclick = () => A.toggleFin(); $('#v-home').onclick = () => v.go(v.home); $('#v-top').onclick = () => v.go({ ...v.home, yaw: 0, pit: 1.55 });
  let rz = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { frame(!v.touched); v.draw(); }); }); ro.observe($('#stage')); ro.observe($('#ai'));
  // abrir archivos soltándolos en cualquier parte
  const so = $('#soltar'); let depth = 0; const has = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (has(e)) { depth++; so.hidden = false; } }); addEventListener('dragleave', e => { if (has(e) && --depth <= 0) { depth = 0; so.hidden = true; } }); addEventListener('dragover', e => { if (has(e)) e.preventDefault(); }); addEventListener('drop', e => { if (!has(e)) return; e.preventDefault(); depth = 0; so.hidden = true; if (e.dataTransfer.files.length) A.openFiles([...e.dataTransfer.files]); });
  $('#file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) A.openFiles(f); };
  A.pickFile = () => $('#file').click();
  const boot = d => { const now = d && d.nodes ? d : LS.get('ahora', null); A.emit('init'); let nodes = []; try { nodes = (now && now.nodes || []).filter(n => n && n.t && n.c); } catch (e) { nodes = []; } A.nodes = nodes; A.name = now && now.name || ''; A.commit(); hb(); if (d && d.q) { $('#q').value = d.q; } A.show(TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : d && d.tab || 'buscar', true); A.emit('sel'); A.emit('boot'); };
  const hot = self.claude && self.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ nodes: A.json().includes('"t":"mesh"') ? [] : A.nodes, name: A.name, tab: A.tab, q: $('#q').value }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data || null);
};

/* ── App de Android ── */
/* Archivos que llegan de otra app: [{url, name}] */
A.recibir = async L => { try { const F = []; for (const q of L) { const r = await fetch(q.url); if (!r.ok) throw new Error('no se puede leer'); F.push(new File([await r.arrayBuffer()], q.name)); } $$('dialog[open]').forEach(d => d.close()); await A.openFiles(F); } catch (e) { console.error(e); A.toast('No he podido abrir ese archivo. Guárdalo en el móvil y pulsa Abrir archivo.'); } };
/* Botón Atrás: cierra lo que esté abierto o vuelve a Buscar; false si ya no queda nada que deshacer */
A.atras = () => { const d = $('#dlg'); if (d.open) d.close(); else if (A.fin) A.toggleFin(false); else if (A.tab === 'crear' && A.sel.size) A.select([]); else if (A.tab !== 'buscar') A.show('buscar'); else return false; return true; };

/* ── Archivos ── */
A.openFiles = async files => {
  try {
    const got = []; for (const f of files) { if (f.size > 150e6) throw new Error('Ese archivo pasa de 150 MB'); got.push(...await A.busy(f.arrayBuffer().then(buf => S.ask({ do: 'read', name: f.name, buf })))); }
    if (got.length > 1) return choose(got); A.addMeshes(got);
  } catch (e) { console.error(e); A.toast(/^(Solo|El ZIP|El archivo|Ese)/.test(e.message) ? e.message + '.' : 'No he podido leer ese archivo. Prueba a bajarlo otra vez o en formato STL.'); }
};
function choose(L) { A.dialog('El archivo trae ' + L.length + ' piezas', `<p class="guia">Marca las que quieras abrir.</p><div class="elige">${L.map((q, i) => { const s = K.sizeOf(K.bbox(q.mesh.v)); return `<label class="tick"><input type="checkbox" data-i="${i}" ${i < 1 ? 'checked' : ''}><span>${esc(q.name)} <small class="guia">${s.map(x => mm(x, 0)).join(' × ')} mm</small></span></label>`; }).join('')}</div><footer><button class="btn" data-all>Marcar todas</button><button class="go" data-ok>Abrir</button></footer>`, d => { $('[data-all]', d).onclick = () => $$('[data-i]', d).forEach(c => { c.checked = true; }); $('[data-ok]', d).onclick = () => { const s = $$('[data-i]:checked', d).map(c => L[+c.dataset.i]); d.close(); if (s.length) A.addMeshes(s); }; }); }
A.meshNode = (mesh, name, col) => { const id = 'm' + Math.random().toString(36).slice(2, 10), b = K.bbox(mesh.v), s = K.sizeOf(b), c = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2); const v = Float64Array.from(mesh.v); for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) v[i + j] -= c[j]; S.MESH.set(id, { v, t: mesh.t }); return { id: S.nid(), t: 'mesh', s, c: [0, 0, s[2] / 2], r: [0, 0, 0], hole: false, col: col || A.pref.col, o: { ref: id }, name }; };
A.addMeshes = L => {
  const small = [], cols = ['azul', 'naranja', 'verde', 'fucsia', 'amarillo', 'turquesa']; const N = L.map((q, i) => { const n = A.meshNode(q.mesh, q.name, cols[i % cols.length]); if (Math.max(...n.s) < 6) small.push(n); return n; });
  const go = keep => { A.nodes = keep ? A.nodes : []; let x = 0; N.forEach((n, i) => { if (N.length > 1) { n.c[0] = x + n.s[0] / 2; x += n.s[0] + 4; } void i; }); A.nodes.push(...N); A.sel = new Set(N.map(n => n.id)); if (N.length > 1) { const b = S.boundsAll(N); N.forEach(n => { n.c[0] -= (b[0] + b[3]) / 2; }); } if (!keep) { A.name = L[0].name.slice(0, 60); A.saved = null; } A.commit(); A.show('imprimir'); if (small.length) A.toast('Mide muy poco: quizá está en pulgadas.', ['Pasar a mm', () => { A.scaleAll(25.4); A.toBed0(); A.commit(); A.emit('print'); }]); };
  go(false); const bad = L.filter(q => q.open).length; if (bad) A.toast('El archivo tiene huecos que no he podido cerrar. Puede imprimirse mal.');
};
})();

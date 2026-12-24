/* imprimir.js — medidas contra los 120 mm, postura, camas, trozos y descarga del STL */
(function () {
'use strict';
const { K, S, App: A } = self, { $, $$, esc, ico, mm, LIM } = A, MAX = 119.6, I9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/* Peso y tiempo aproximados: 2 paredes de 0,4 mm y 15 % de relleno en PLA */
A.estimate = i => { const sh = Math.min(i.vol, i.area * .78), v = sh + (i.vol - sh) * .15, g = v * .00124, s = v / 5.2 + i.size[2] / .2 * 1.6 + 120, h = Math.floor(s / 3600), m = Math.max(5, Math.round(s % 3600 / 300) * 5); return { g: g < 10 ? mm(g, 1) : mm(g, 0), m: v / 2.405 / 1000, t: h ? h + ' h' + (m >= 60 ? '' : ' ' + m + ' min') : m + ' min' }; };

/* P: lo que se enseña y se descarga. modo una | bloques | trozos; camas = [{name, mesh, info, open, col}] */
let P = { modo: 'una', camas: [], cur: 0 }, clave = '', run = 0, fac = 1, over = false;
const hojas = L => L.flatMap(n => S.isBox(n) ? [n] : hojas(S.explode(n))), soloB = n => !n.hole && hojas([n]).every(k => k.t === 'brick' && !k.hole);
const bricks = () => hojas(A.nodes.filter(soloB)), resto = () => A.nodes.filter(n => !soloB(n));
/* 'montados': unos encima de otros; 'sueltos': todos apoyados en la cama; '': hay otras piezas */
const clase = () => { const z = hojas(A.nodes).filter(n => n.t === 'brick' && !n.hole).map(n => n.c[2] - n.s[2] / 2); return !z.length || hojas(A.nodes.filter(n => !(n.t === 'gen' && S.fijo(n)))).some(n => !n.hole && n.t !== 'brick' && n.t !== 'text') ? '' : Math.max(...z) - Math.min(...z) > 1 ? 'montados' : 'sueltos'; };
const put = (mesh, col) => { const b = K.bbox(mesh.v); return K.transform(mesh, I9, [-(b[0] + b[3]) / 2, -(b[1] + b[4]) / 2, -b[2]]); };

async function calc(anim) {
  const t = ++run; if (!A.nodes.length) { P = { modo: 'una', camas: [], cur: 0 }; A.setSingle(null); return draw(); }
  if (!bricks().length && P.modo === 'bloques') P.modo = 'una';
  try {
    if (P.modo === 'bloques') { const L = await A.busy(plates()); if (t !== run) return; P = { ...P, camas: L, cur: Math.min(P.cur, L.length - 1) }; }
    else if (P.modo === 'una') { const r = await A.busy(S.final(A.nodes)); if (t !== run) return; if (!r.mesh.t.length) { P = { modo: 'una', camas: [], cur: 0, vacia: true }; A.setSingle(null); return draw(); } const m = put(r.mesh); P = { modo: 'una', camas: [{ name: A.name || 'pieza', mesh: m, info: { ...r.info, box: K.bbox(m.v) }, open: r.open }], cur: 0 }; }
    show(anim); draw();
  } catch (e) { console.error(e); if (t === run) { P = { modo: 'una', camas: [], cur: 0, mal: true }; draw(); } }
}
function show(anim) { const c = P.camas[P.cur]; if (!c) return A.setSingle(null); A.view.over = over; A.setSingle(c.mesh, [0, 0, 0], anim); $('#capa').value = 1000; capa(); }

/* ── Bloques sueltos: por colores y tumbados dentro de 118 mm ── */
async function plates() {
  const by = new Map(); for (const n of bricks()) { if (!by.has(n.col)) by.set(n.col, []); const s = n.s, turn = s[1] > s[0]; by.get(n.col).push({ n, turn, w: turn ? s[1] : s[0], d: turn ? s[0] : s[1] }); }
  const out = []; for (const [col, L] of by) { const C = K.pack(L, 118, 3); for (const [i, items] of C.entries()) { const w = Math.max(...items.map(q => q.x + q.w)), d = Math.max(...items.map(q => q.y + q.d)); const nodes = items.map(q => ({ ...q.n, id: S.nid(), r: [0, 0, q.turn ? 90 : 0], c: [q.x + q.w / 2 - w / 2, q.y + q.d / 2 - d / 2, q.n.s[2] / 2] })), r = await S.final(nodes); out.push({ name: 'bloques ' + col + (C.length > 1 ? ' ' + (i + 1) : ''), label: col[0].toUpperCase() + col.slice(1) + (C.length > 1 ? ' ' + (i + 1) : ''), n: items.length, col, mesh: r.mesh, info: r.info, open: r.open }); } }
  const rest = resto(); if (rest.some(n => !n.hole)) { const r = await S.final(rest); if (r.mesh.t.length) { const m = put(r.mesh); out.push({ name: 'resto', label: 'Lo demás', mesh: m, info: K.analyse(m), open: r.open }); } } return out;
}
async function cut() {
  const c = P.camas[0]; if (!c) return; const t = ++run;
  try { const r = await A.busy(S.ask({ do: 'split', mesh: { v: c.mesh.v, t: c.mesh.t, s: c.mesh.s }, lim: [118, 118, 118], pins: true })); if (t !== run) return; P = { modo: 'trozos', cur: 0, pins: r.pins, n: r.n, camas: r.parts.map((q, i) => { const m = put(q.mesh); return { name: (A.name || 'pieza') + ' trozo ' + (i + 1), label: 'Trozo ' + (i + 1), mesh: m, info: K.analyse(m), open: K.openEdges(m) }; }) }; show(true); draw(); }
  catch (e) { console.error(e); A.toast('No he podido partirla. Prueba a reducirla.'); }
}

/* ── Panel ── */
const nice = s => s.map(x => mm(x)).join(' × ') + ' mm';
function draw() {
  const box = $('#p-imprimir'), c = P.camas[P.cur]; $('.capas').hidden = !c;
  if (!c) { box.innerHTML = P.vacia ? `<h2>No queda nada que imprimir</h2><p class="guia" style="margin-top:8px">Los agujeros se comen toda la pieza. Vuelve a Crear y quita alguno.</p><button class="btn" style="margin-top:16px" id="i-cr">Ir a Crear</button>` : P.mal ? `<h2>No he podido preparar la pieza</h2><p class="guia" style="margin-top:8px">Vuelve a Crear, cambia un poco alguna medida e inténtalo otra vez.</p><button class="btn" style="margin-top:16px" id="i-cr">Ir a Crear</button>` : `<h2>Todavía no hay nada en la cama</h2><p class="guia" style="margin-top:8px">Elige un modelo, crea una pieza o abre un archivo que te hayas bajado. Aquí verás si cabe en los 120 mm de tu JOY.</p><div class="par"><button class="btn" id="i-bu">Buscar un modelo</button><button class="btn" id="i-cr">Crear una pieza</button><button class="btn w2" id="i-op">${ico('abrir')}Abrir archivo</button></div>`; bind(box); return; }
  const s = c.info.size, ok = s.every(x => x <= LIM + .02), una = P.modo === 'una', e = A.estimate(c.info), nb = bricks().length, cl = clase(), soli = A.nodes.some(n => n.t === 'brick' || S.fijo(n)), cols = new Set(c.mesh.s || []).size, ax = ['Ancho', 'Fondo', 'Alto'], big = s.map((x, i) => [x - LIM, ax[i].toLowerCase()]).filter(q => q[0] > .02).sort((a, b) => b[0] - a[0]), sup = c.info.over > Math.max(110, c.info.base * .1), brk = P.modo === 'bloques', bl = brk || cl === 'sueltos', lit = s[1] < 7 && s[2] > 40 && A.nodes.some(n => n.name === 'Foto en relieve');
  const cuts = s.map(x => Math.max(1, Math.ceil(x / 118 - 1e-6))).reduce((a, b) => a * b, 1), pct = Math.round(fac * 100);
  box.innerHTML = `<div class="estado ${ok ? '' : 'no'}"><i>${ico(ok ? 'si' : 'x')}</i><div><h2>${ok ? (P.camas.length > 1 ? 'Todas caben' : 'Cabe en tu JOY') : 'No cabe'}</h2><p>${ok ? (una ? nice(s) : `${P.camas.length} ${P.camas.length === 1 ? 'cama' : 'camas'}${brk ? ' con ' + nb + ' bloques' : P.pins ? ', con agujeros para unirlos' : ''}`) : 'Se pasa ' + big.map(q => mm(q[0]) + ' mm de ' + q[1]).join(' y ')}</p></div></div>
  ${nb > 1 ? `<div class="seg" style="margin-bottom:16px"><button data-m="una" aria-pressed="${!brk}">${cl === 'sueltos' ? 'Como están' : 'Montado, en una pieza'}</button><button data-m="bloques" aria-pressed="${brk}">${cl === 'sueltos' ? 'Por colores' : 'Bloques sueltos'}</button></div>` : ''}
  ${P.camas.length > 1 ? `<div class="camas" style="margin:0 0 16px" role="group" aria-label="Camas">${P.camas.map((q, i) => `<button data-c="${i}" aria-pressed="${i === P.cur}">${q.col ? `<i style="--c:${S.colOf(q.col).h}"></i>` : ''}${esc(q.label)}${q.n ? ' (' + q.n + ')' : ''}</button>`).join('')}</div>` : ''}
  <div class="barras">${ax.map((a, i) => `<div class="bm ${s[i] > LIM + .02 ? 'no' : ''}"><span>${a}</span><div><i style="width:${Math.min(100, s[i] / LIM * 100)}%"></i></div><b>${mm(s[i])} / 120</b></div>`).join('')}</div>
  ${una ? `${ok ? '' : `${soli ? (nb > 1 ? `<p class="guia" style="margin-top:12px">Elige arriba «${cl === 'sueltos' ? 'Por colores' : 'Bloques sueltos'}» y los reparto en varias camas.</p>` : '') : '<button class="go bajar" id="i-fit" style="margin-top:16px">Reducir hasta que quepa</button>'}${cl ? '' : `<button class="btn" id="i-cut" style="width:100%${soli ? ';margin-top:12px' : ''}">Partir en ${cuts} trozos</button>`}`}
    ${soli ? '<p class="guia" style="margin-top:12px">Los bloques no se cambian de tamaño: dejarían de encajar.</p>' : `<label class="sl" for="i-sc" style="margin-top:14px"><span>Tamaño</span><output>${pct} %</output><input type="range" id="i-sc" min="10" max="300" value="${pct}"></label>`}
    ${cl === 'sueltos' ? '' : `<div class="par"><button class="btn" id="i-pose">Mejor postura</button>${soli ? '' : `<button class="btn" id="i-max">Lo más grande posible</button>`}</div><div class="g90"><button class="btn" data-r="0">Girar X</button><button class="btn" data-r="1">Girar Y</button><button class="btn" data-r="2">Girar Z</button></div>`}` : P.modo === 'trozos' ? `<div class="par"><button class="btn w2" id="i-back">Volver a la pieza entera</button></div>${P.pins ? '<p class="guia" style="margin-top:12px">Cada unión lleva agujeros de 2,1 mm: mete un trocito de filamento de 1,75 mm y una gota de pegamento.</p>' : ''}` : ''}
  <h3 class="pd">Lo que gasta, más o menos</h3><div class="dat"><div><b>${e.t}</b>de impresión</div><div><b>${e.g} g</b>de PLA</div><div><b>${mm(e.m, 1)} m</b>de filamento</div></div>
  <h3 class="pd">Ajustes que te recomiendo</h3><ul class="reco">
    <li><b>Soportes</b><span>${bl ? 'No. El techo de cada bloque se imprime en puente.' : cl ? 'Casi nunca. Los techos de dentro de los bloques se imprimen en puente: ponlos solo si algo vuela por fuera. ' : sup ? `Sí. Hay ${mm(c.info.over / 100)} cm² que quedan en el aire. ` : 'No hacen falta.'}${!bl && c.info.over > 60 ? `<label class="tick" style="min-height:36px"><input type="checkbox" id="i-ov" ${over ? 'checked' : ''}><span>Marcar esas zonas en naranja</span></label>` : ''}</span></li>
    <li><b>Adherencia</b><span>${c.info.base < 250 || s[2] > 5 * Math.sqrt(c.info.base) ? 'Balsa o borde: apoya poco y tu JOY no tiene cama caliente.' : 'Borde fino. Tu JOY no tiene cama caliente y ayuda a que no se despegue.'}</span></li>
    <li><b>Capa</b><span>${lit ? '0,12 mm' : bl ? '0,16 mm, para que encajen mejor' : s[2] < 12 ? '0,16 mm' : '0,2 mm'}</span></li><li><b>Relleno</b><span>${lit ? '100 %' : bl ? '20 %' : '15 %'}</span></li>${cols > 1 ? '<li><b>Color</b><span>Sale todo del filamento que pongas. Los colores de la pantalla solo distinguen las partes.</span></li>' : brk && P.camas.length > 1 ? '<li><b>Color</b><span>Cambia de filamento entre una cama y otra.</span></li>' : ''}</ul>
  ${c.open ? '<p class="guia" style="margin-top:10px;color:var(--mal)">Esta malla tiene huecos. Mira la vista por capas en la app X-MAKER antes de imprimir.</p>' : ''}
  <div class="baja${P.camas.length > 1 ? ' dos' : ''}"><button class="go bajar" id="i-dl" ${ok ? '' : 'disabled'}>${ico('bajar')}Descargar ${P.camas.length < 2 ? 'STL' : brk ? 'cama' : 'trozo'}</button>${P.camas.length > 1 ? `<button class="btn" id="i-zip">${brk ? 'Todas' : 'Todos'} en un ZIP</button>` : ''}</div>
  <h3 class="pd">Pasarlo a la impresora</h3><ol class="pasos"><li><span>Abre la app X-MAKER en el móvil, la tablet o el ordenador y conecta la JOY.</span></li><li><span>Entra en PRINTER y toca «Go slicing». En versiones anteriores pone «Slice» o «Import External Model».</span></li><li><span>Toca la carpeta, abajo a la izquierda, elige «Import local files» y abre el STL.</span></li><li><span>Pon los ajustes de arriba en el icono de la esquina superior derecha y toca Print.</span></li></ol>
  <p class="guia" style="padding:6px 0 28px"><a href="https://wiki.aoseed.com/en/faq/import" target="_blank" rel="noopener noreferrer">Guía oficial de AOSEED con fotos</a></p>`;
  bind(box);
}
function bind(b) {
  const on = (id, f) => { const e = $('#' + id, b); if (e) e.onclick = f; }; on('i-bu', () => A.show('buscar')); on('i-cr', () => A.show('crear')); on('i-op', A.pickFile);
  on('i-fit', () => fitTo(1)); on('i-max', () => fitTo(1)); on('i-cut', cut); on('i-back', () => { P.modo = 'una'; calc(); });
  on('i-pose', async () => { const c = P.camas[0]; try { const r = await A.busy(S.ask({ do: 'pose', mesh: { v: c.mesh.v, t: c.mesh.t }, lim: [LIM, LIM, LIM] })); if (r.R.every((x, i) => Math.abs(x - I9[i]) < 1e-6)) return A.toast('Ya está en su mejor postura.'); A.spinAll(r.R); edited(true); } catch (e) { A.toast('No he podido calcular la postura.'); } });
  $$('[data-r]', b).forEach(e => { e.onclick = () => { const Q = [0, 0, 0]; Q[+e.dataset.r] = 90; A.spinAll(K.rot(Q)); edited(); }; }); $$('[data-c]', b).forEach(e => { e.onclick = () => { P.cur = +e.dataset.c; show(true); draw(); }; }); $$('[data-m]', b).forEach(e => { e.onclick = () => { if (P.modo === e.dataset.m) return; P.modo = e.dataset.m; P.cur = 0; calc(true); }; });
  const sc = $('#i-sc', b); if (sc) { const s0 = +sc.value; sc.oninput = () => { sc.parentNode.querySelector('output').textContent = sc.value + ' %'; }; sc.onchange = () => { fac *= +sc.value / s0; A.scaleAll(+sc.value / s0); A.toBed0(); edited(); }; }
  const o = $('#i-ov', b); if (o) o.onchange = () => { over = o.checked; A.view.over = over; A.view.draw(); if (over) A.view.go({ pit: -.28 }); else A.view.go(A.view.home); };
  on('i-dl', () => { const c = P.camas[P.cur]; A.save(file(c.name) + '.stl', K.writeSTL(centered(c.mesh))); }); on('i-zip', () => A.save(file(A.name || 'piezas') + '.zip', K.writeZIP(P.camas.map(c => ({ name: file(c.name) + '.stl', data: new Uint8Array(K.writeSTL(centered(c.mesh))) })))));
}
const centered = m => { const b = K.bbox(m.v); return K.transform(m, I9, [60 - (b[0] + b[3]) / 2, 60 - (b[1] + b[4]) / 2, -b[2]]); };
const file = s => (String(s).normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'pieza').slice(0, 60);
const fitTo = () => { const s = P.camas[0].info.size, f = MAX / Math.max(...s); fac *= f; A.scaleAll(f); A.toBed0(); edited(true); };
const edited = anim => { A.commit(); P.modo = 'una'; calc(anim).then(() => { clave = A.json(); }); };

/* ── Vista por capas ── */
function capa() { const c = P.camas[P.cur], v = +$('#capa').value, h = c ? c.info.size[2] : 0, z0 = c ? c.info.box[2] : 0; if (A.view.dead) return; if (v >= 1000 || !c) { if (!A.view.anim) A.view.clip = 999; $('#capa-o').textContent = c ? Math.ceil(h / .2) + ' capas' : ''; } else { const n = Math.max(1, Math.round(v / 1000 * h / .2)); A.view.anim = null; A.view.glow = false; A.view.clip = z0 + n * .2; $('#capa-o').textContent = 'capa ' + n; } A.view.draw(); }
$('#capa').oninput = capa;

A.listen('tab', t => { if (t !== 'imprimir') return; const k = A.json(); if (k !== clave) { fac = 1; P.modo = clase() === 'montados' && !resto().length ? 'bloques' : 'una'; P.cur = 0; clave = k; } over = false; $('#p-imprimir').scrollTop = 0; calc(true).then(() => { clave = A.json(); }); });
A.listen('print', () => calc());
A.printState = () => P;
})();

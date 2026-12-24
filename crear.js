/* crear.js — paleta de formas, ajustes de la pieza elegida, dibujo e imágenes */
(function () {
'use strict';
const { K, S, App: A, LIB } = self, { $, $$, esc, ico, mm } = A;

/* ── Paleta ── [forma, nombre, tamaño, opciones, color] */
const PAL = A.PAL = [
  ['Básicas', [['box', 'Cubo', [30, 30, 30]], ['cyl', 'Cilindro', [30, 30, 30]], ['sphere', 'Bola', [30, 30, 30]], ['cone', 'Cono', [30, 30, 34]], ['pyr', 'Pirámide', [32, 32, 28], { n: 4 }], ['wedge', 'Rampa', [30, 30, 22]], ['roof', 'Tejado', [32, 34, 20]], ['dome', 'Media bola', [36, 36, 18]], ['half', 'Medio tubo', [34, 30, 17]], ['torus', 'Aro', [40, 40, 9], { g: 9 }], ['tube', 'Tubo', [32, 32, 30], { g: 3 }], ['capsule', 'Cápsula', [18, 18, 40]], ['egg', 'Huevo', [27, 27, 34]], ['arch', 'Puerta', [20, 10, 30]], ['prism', 'Hexágono', [34.64, 40, 14], { n: 6 }]]],
  ['Letras y figuras', [['text', 'Texto', [40, 15, 4], { txt: 'Hola', f: 'gorda' }], ['star', 'Estrella', [38, 36, 6], { n: 5, k: .48 }], ['heart', 'Corazón', [36, 32, 6]], ['cloud', 'Nube', [44, 28, 6]], ['moon', 'Luna', [26, 36, 6], { k: .55 }], ['drop', 'Gota', [26, 36, 6]], ['bolt', 'Rayo', [26, 36, 6]], ['cross', 'Cruz', [32, 32, 6], { k: .34 }], ['arrow', 'Flecha', [40, 28, 6]], ['gear', 'Engranaje', [40, 40, 8], { n: 16, hole: 4, k: .2 }], ['spring', 'Muelle', [24, 24, 36], { n: 5, g: 3 }], ['vase', 'Jarrón', [44, 44, 56], { n: 8, a: .08, twist: 60, top: 1.1, bulge: .2, g: 1.6, floor: 2 }]]],
  ['Bloques encajables', [['brick', '2 × 4', 0, { n: 2, m: 4, h: 3 }, 'rojo'], ['brick', '2 × 3', 0, { n: 2, m: 3, h: 3 }, 'azul'], ['brick', '2 × 2', 0, { n: 2, m: 2, h: 3 }, 'amarillo'], ['brick', '1 × 4', 0, { n: 1, m: 4, h: 3 }, 'verde'], ['brick', '1 × 2', 0, { n: 1, m: 2, h: 3 }, 'naranja'], ['brick', '1 × 1', 0, { n: 1, m: 1, h: 3 }, 'blanco'], ['brick', 'Esquina', 0, { n: 2, m: 2, h: 3, kind: 'esquina' }, 'turquesa'], ['brick', 'Placa', 0, { n: 2, m: 4, h: 1 }, 'celeste'], ['brick', 'Lisa', 0, { n: 2, m: 4, h: 1, liso: true }, 'gris'], ['brick', 'Placa redonda', 0, { n: 4, m: 4, h: 1, kind: 'cilindro' }, 'fucsia'], ['brick', 'Placa base', 0, { n: 14, m: 14, h: 1 }, 'lima']]],
  ['Bloques especiales', [['brick', 'Rampa', 0, { n: 2, m: 2, h: 3, kind: 'rampa' }, 'rojo'], ['brick', 'Tejado', 0, { n: 4, m: 2, h: 3, kind: 'tejado' }, 'naranja'], ['brick', 'Rampa al revés', 0, { n: 2, m: 2, h: 3, kind: 'invertida' }, 'azul'], ['brick', 'Redondeado', 0, { n: 2, m: 2, h: 3, kind: 'redondo' }, 'morado'], ['brick', 'Cilindro', 0, { n: 2, m: 2, h: 3, kind: 'cilindro' }, 'amarillo'], ['brick', 'Cono', 0, { n: 2, m: 2, h: 6, kind: 'cono' }, 'rojo'], ['brick', 'Cúpula', 0, { n: 2, m: 2, h: 3, kind: 'cupula' }, 'celeste'], ['brick', 'Arco', 0, { n: 1, m: 4, h: 3, kind: 'arco' }, 'turquesa'], ['brick', 'Puerta', 0, { n: 1, m: 4, h: 9, kind: 'arco' }, 'marrón'], ['brick', 'Ventana', 0, { n: 4, m: 1, h: 9, kind: 'ventana' }, 'blanco'], ['brick', 'Valla', 0, { n: 4, m: 1, h: 6, kind: 'valla' }, 'madera'], ['brick', 'Ala izquierda', 0, { n: 3, m: 4, h: 1, kind: 'ala-izq' }, 'gris'], ['brick', 'Ala derecha', 0, { n: 3, m: 4, h: 1, kind: 'ala-der' }, 'gris'], ['brick', 'Flor', 0, { n: 3, m: 3, h: 1, kind: 'flor' }, 'rosa'], ['brick', 'Con agujeros', 0, { n: 1, m: 4, h: 3, kind: 'agujeros' }, 'gris'], ['brick', 'Rueda', 0, { n: 3, m: 3, h: 2, kind: 'rueda' }, 'negro'], ['brick', 'Eje', 0, { n: 1, m: 6, h: 1, kind: 'eje' }, 'gris']]],
];
const FLATP = A.PALF = PAL.flatMap(g => g[1]);
A.palNode = (i, x) => { const [t, name, s, o, col] = FLATP[i], n = { id: S.nid(), t, s: s ? s.slice() : [1, 1, 1], c: [0, 0, 0], r: [0, 0, 0], hole: false, col: col || (x && x.col) || A.pref.col, o: { ...(o || {}) }, name: t === 'brick' ? 'Bloque ' + name.toLowerCase() : name }; if (t === 'brick') n.s = K.brickSize(n.o); if (t === 'text') { const [w, d] = S.T.box(n.o.txt, n.o.f, 14); n.s = [w, d, 4]; } return n; };
const sprite = (i, cols, n, url) => { const rows = Math.ceil(n / cols), c = i % cols, r = i / cols | 0; return `--im:url(${url});background-position:${c / (cols - 1) * 100}% ${rows > 1 ? r / (rows - 1) * 100 : 0}%`; };
A.sprite = sprite;

function palette() {
  let i = 0; $('#pal').innerHTML = `<h3>Traer algo tuyo</h3><div class="tiles">${[['dibujo', 'lapiz', 'Dibujar'], ['imagen', 'imagen', 'De una imagen'], ['relieve', 'relieve', 'Foto en relieve'], ['archivo', 'abrir', 'Archivo 3D']].map(([k, ic, l]) => `<button class="tile" data-do="${k}">${ico(ic)}${l}</button>`).join('')}</div>` + PAL.map(([g, L]) => `<h3>${g}</h3><div class="tiles">${L.map(q => `<button class="tile" data-i="${i}"><i style="${sprite(i++, 8, FLATP.length, 'formas.webp')}"></i>${q[1]}</button>`).join('')}</div>`).join('');
  $('#pal').onclick = e => {
    const b = e.target.closest('.tile'); if (!b) return; if (b.dataset.do) return ({ dibujo: draw, imagen: () => pickImg('sil'), relieve: () => pickImg('rel'), archivo: A.pickFile })[b.dataset.do]();
    if (skip) { skip = false; return; } put(A.palNode(+b.dataset.i));
  };
  // con ratón se puede arrastrar la forma hasta la cama
  let skip = false; $('#pal').addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-i]'); if (!b || e.pointerType === 'touch' || e.button) return; const x = e.clientX, y = e.clientY; let n = null; b.setPointerCapture(e.pointerId);
    const mv = q => {
      const r = $('#stage').getBoundingClientRect(), px = q.clientX - r.left, py = q.clientY - r.top; if (!n && (Math.hypot(q.clientX - x, q.clientY - y) < 8 || px < 0 || py < 0 || px > r.width || py > r.height)) return;
      const p = A.view.onPlane(px, py, [0, 0, 0], [0, 0, 1]); if (!p || Math.hypot(p[0], p[1]) > 200) return; const br = FLATP[+b.dataset.i][0] === 'brick';
      if (!n) { skip = true; if (A.fin) A.toggleFin(false); n = A.palNode(+b.dataset.i); A.add(n, [p[0], p[1]]); A.drag = { k: 'move', quiet: true, list: [], n, id: -9 }; }
      if (br) A.brickPlace(n, p[0], p[1]); else { n.c[0] = Math.round(p[0]); n.c[1] = Math.round(p[1]); } A.sync();
    };
    const fin = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', fin); b.removeEventListener('pointercancel', fin); if (n) { A.drag = null; A.commit(); A.sync(); A.emit('sel'); setTimeout(() => { skip = false; }, 60); } };
    b.addEventListener('pointermove', mv); b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', fin);
  });
}
const put = A.put = n => { if (A.fin) A.toggleFin(false); const uno = !A.nodes.length; A.add(n); if (uno && n.t === 'brick' && n.o.n < 9) A.view.go({ t: [0, 0, 22], d: A.view.home.d * .62 }); A.commit(); A.sync(); A.emit('sel'); if (A.small()) A.toast('Añadido: ' + (n.name || 'pieza').toLowerCase(), ['Ajustar', () => seg('insp')]); };

/* ── Pestañas del panel en pantallas pequeñas ── */
const seg = A.seg = k => { $$('#seg-crear button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === k)); $$('#p-crear .sub').forEach(e => e.classList.toggle('on', e.id === k)); };
$('#seg-crear').onclick = e => { const b = e.target.closest('button'); if (b) seg(b.dataset.p); };

const TIPO = [['recto', 'Recto'], ['esquina', 'Esquina'], ['redondo', 'Redondeado'], ['cilindro', 'Cilindro'], ['cono', 'Cono'], ['cupula', 'Cúpula'], ['rampa', 'Rampa'], ['invertida', 'Rampa al revés'], ['tejado', 'Tejado'], ['arco', 'Arco o puerta'], ['ventana', 'Ventana'], ['valla', 'Valla'], ['ala-izq', 'Ala izquierda'], ['ala-der', 'Ala derecha'], ['agujeros', 'Con agujeros'], ['flor', 'Flor']];
/* ── Ajustes propios de cada forma ── [clave, texto, mín, máx, paso, unidad] */
const half = n => Math.min(n.s[0], n.s[1]) / 2, OPT = {
  box: n => [['r', 'Esquinas redondas', 0, Math.floor(half(n)), .5, 'mm'], ['all', 'Redondear también arriba y abajo', 'bool']],
  cyl: n => [['b', 'Borde suavizado', 0, Math.max(1, Math.floor(Math.min(half(n), n.s[2] / 2))), .5, 'mm'], ['n', 'Lados', 0, 12, 1, '', x => x < 3 ? 'redondo' : x]],
  cone: () => [['k', 'Ancho de la punta', 0, 1.5, .05, '%']], torus: n => [['g', 'Grosor', 1, Math.floor(half(n)), .5, 'mm']],
  tube: n => [['g', 'Pared', .8, Math.max(2, Math.floor(half(n)) - 1), .2, 'mm'], ['n', 'Lados', 0, 12, 1, '', x => x < 3 ? 'redondo' : x]],
  pyr: () => [['n', 'Lados', 3, 12, 1, ''], ['k', 'Ancho de la punta', 0, 1, .05, '%']], prism: () => [['n', 'Lados', 3, 12, 1, ''], ['twist', 'Retorcer', 0, 180, 5, '°'], ['top', 'Tamaño de arriba', 0, 1.6, .05, '%', 0, 1]],
  star: () => [['n', 'Puntas', 3, 16, 1, ''], ['k', 'Gordura', .15, .9, .05, '%'], ['top', 'Tamaño de arriba', 0, 1.6, .05, '%', 0, 1]], moon: () => [['k', 'Gordura', .2, .85, .05, '%']], cross: () => [['k', 'Gordura', .1, .8, .02, '%']],
  gear: n => [['n', 'Dientes', 6, 40, 1, ''], ['k', 'Fondo del diente', .06, .4, .02, '%'], ['hole', 'Radio del agujero', 0, Math.floor(half(n) * .7), .1, 'mm']], spring: n => [['n', 'Vueltas', 1, 14, .5, ''], ['g', 'Grosor', 1, Math.max(2, Math.floor(half(n) * .6)), .2, 'mm']],
  vase: () => [['form', 'Contorno', 'opt', [['ondas', 'Ondas'], ['lados', 'Caras planas']], 'ondas'], ['n', 'Ondas o caras', 0, 16, 1, '', x => x < 1 ? 'liso' : x], ['twist', 'Retorcer', 0, 360, 5, '°'], ['top', 'Boca', .4, 2, .05, '%', 0, 1.2], ['bulge', 'Panza', -.3, .6, .05, '%', 0, 0], ['g', 'Pared', .8, 6, .2, 'mm', 0, 1.6], ['floor', 'Suelo', 0, 8, .5, 'mm', 0, 2]],
  poly: () => [['twist', 'Retorcer', 0, 180, 5, '°'], ['top', 'Tamaño de arriba', 0, 1.6, .05, '%', 0, 1]],
  brick: n => {
    const T = K.TIPOS[n.o.kind] || K.TIPOS.recto, l = T.l, tope = n.o.x2 ? 7 : T === K.TIPOS.recto ? 14 : 10, L = [], med = x => mm(x * 8) + ' mm'; if (!T.libre && n.o.kind !== 'forma') L.push(['kind', 'Tipo', 'opt', TIPO, 'recto']); if (n.o.kind === 'forma') return L;
    if (l[0] < l[1]) L.push(['n', T.libre ? 'Diámetro' : T.red ? 'Botones de diámetro' : 'Botones de ancho', l[0], Math.min(l[1], T.libre ? 8 : tope), 1, '', T.libre ? med : null]); if (!T.red && l[2] < l[3]) L.push(['m', T.libre ? 'Largo' : 'Botones de largo', l[2], n.o.kind === 'arco' || n.o.kind === 'agujeros' || T.libre ? l[3] : Math.min(l[3], tope), 1, '', T.libre ? med : null]);
    if (l[4] < l[5]) L.push(['h', T.libre ? 'Grosor' : 'Alto', l[4], Math.min(l[5], 15), 1, '', x => mm(x * (n.o.x2 ? 6.4 : 3.2)) + ' mm']); if (['recto', 'redondo', 'cilindro', 'esquina', 'arco', 'ala-izq', 'ala-der'].includes(n.o.kind || 'recto')) L.push(['liso', 'Sin botones arriba', 'bool']); return L;
  },
};
for (const t of ['heart', 'cloud', 'drop', 'bolt', 'arrow']) OPT[t] = OPT.poly;
const fmt = (u, v, f) => f ? f(v) : u === '%' ? Math.round(v * 100) + ' %' : mm(v) + (u ? (u === '°' ? '' : ' ') + u : '');
const slider = (id, l, v, a, b, st, out) => `<label class="sl" for="${id}"><span>${l}</span><output>${out}</output><input type="range" id="${id}" data-o="${id.slice(2)}" min="${a}" max="${b}" step="${st}" value="${v}"></label>`;
const tick = (id, l, v) => `<label class="tick" for="${id}"><input type="checkbox" id="${id}" data-o="${id.slice(2)}" ${v ? 'checked' : ''}><span>${l}</span></label>`;
const select = (id, l, v, opts) => `<label class="num" for="${id}" style="margin-top:10px">${l}<select class="sel" id="${id}" data-o="${id.slice(2)}">${opts.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
const text = (id, l, v, max) => `<label class="num" for="${id}" style="margin-top:10px">${l}<input type="text" id="${id}" data-o="${id.slice(2)}" value="${esc(v)}" maxlength="${max || 40}" autocomplete="off"></label>`;
const fonts = Object.entries(S.FONTS).map(([k, f]) => [k, f.n]);

function optHTML(n) {
  if (n.t === 'text') return text('o-txt', 'Texto', n.o.txt, 40) + select('o-f', 'Letra', n.o.f, fonts) + tick('o-up', 'Letras de pie', n.o.up);
  if (n.t === 'gen') { const L = LIB.find(l => l.id === n.o.g), p = S.full(L, n.o.p); return (L.params || []).map(q => q.type === 'text' ? text('o-' + q.k, q.l, p[q.k], q.max) : q.type === 'font' ? select('o-' + q.k, q.l, p[q.k], fonts) : q.type === 'opt' ? select('o-' + q.k, q.l, p[q.k], q.opts) : q.type === 'bool' ? tick('o-' + q.k, q.l, p[q.k]) : slider('o-' + q.k, q.l, p[q.k], q.min, q.max, q.step, fmt(q.u, p[q.k]))).join('') + (L.tip ? `<p class="guia" style="margin-top:12px">${esc(L.tip)}</p>` : ''); }
  const f = OPT[n.t]; if (!f) return ''; return f(n).map(([k, l, a, b, st, u, fn, d]) => a === 'bool' ? tick('o-' + k, l, n.o[k]) : a === 'opt' ? select('o-' + k, l, n.o[k] || st, b) : slider('o-' + k, l, n.o[k] === undefined ? (d === undefined ? (k === 'b' || k === 'r' || k === 'n' ? 0 : a) : d) : n.o[k], a, b, st, fmt(u, n.o[k] === undefined ? (d === undefined ? 0 : d) : n.o[k], fn))).join('');
}
function setOpt(n, k, v, done) {
  if (n.t === 'text' && (k === 'txt' || k === 'f')) { // conserva la altura de la mayúscula
    const go = () => { const I = S.textInfo(n.o.txt, n.o.f), hi = n.o.up ? 2 : 1, cap = n.s[hi] * I.cap / I.h, rx = n.s[0] / (I.w * n.s[hi] / I.h) || 1; n.o = { ...n.o, [k]: v }; const J = S.textInfo(n.o.txt, n.o.f), z = n.c[2] - n.s[2] / 2, q = cap / J.cap; n.s = n.s.slice(); n.s[0] = Math.max(1, J.w * q * rx); n.s[hi] = Math.max(1, J.h * q); n.c[2] = z + n.s[2] / 2; };
    const w = S.useFont(k === 'f' ? v : n.o.f, k === 'txt' ? v : n.o.txt); if (w && k === 'f') { w.then(() => { go(); A.commit(); A.sync(); live(); }); return; } go(); return;
  }
  if (n.t === 'text' && k === 'up') { const z = S.bounds(n)[2]; n.o = { ...n.o, up: v }; n.s = [n.s[0], n.s[2], n.s[1]]; n.c[2] += z - S.bounds(n)[2]; return; }
  if (n.t === 'gen') { A.keepFloor(n); const L = LIB.find(l => l.id === n.o.g); n.o = { ...n.o, p: { ...S.full(L, n.o.p), [k]: v } }; return; }
  if (n.t === 'brick') {
    const z = S.bounds(n)[2], o = { ...n.o, [k]: v }; if (k === 'n' && (K.TIPOS[o.kind] || {}).red) o.m = v; if (k === 'kind') { if (v === 'valla' || v === 'ventana') Object.assign(o, { n: Math.max(o.n, o.m), m: 1, h: v === 'valla' ? 6 : 9 }); if (v === 'recto') delete o.kind; }
    S.setBrick(n, o); if (S.rejilla(n)) { const c = n.c.slice(); A.brickPlace(n, c[0], c[1]); n.c[2] = z + n.s[2] / 2; } else n.c[2] += z - S.bounds(n)[2]; if (k === 'kind' && done) setTimeout(render); return;
  }
  n.o = { ...n.o, [k]: v };
}

/* ── Panel de la pieza ── */
const deBloque = n => { const { kind, h, liso } = n.o, t = kind === 'arco' ? (h > 5 ? 'Puerta' : 'Arco') : kind === 'cilindro' && h === 1 ? 'Placa redonda' : kind && kind !== 'recto' ? { rueda: 'Rueda', eje: 'Eje', forma: 'Figura con botones' }[kind] || (TIPO.find(q => q[0] === kind) || [0, 'Bloque'])[1] : h === 1 ? (liso ? 'Lisa' : 'Placa') : 'Bloque'; return kind === 'flor' || kind === 'forma' ? t : kind === 'rueda' ? t + ' de ' + n.o.n * 8 + ' mm' : kind === 'eje' ? t + ' de ' + n.o.m * 8 + ' mm' : `${t} ${n.o.n} × ${n.o.m}`; };
const nameOf = A.nameOf = n => n.t === 'brick' && (!n.name || /^Bloque/.test(n.name)) ? deBloque(n) : n.name || ({ gen: 'Modelo', group: 'Grupo', mesh: 'Archivo' })[n.t] || (FLATP.find(q => q[0] === n.t) || [0, 'Pieza'])[1];
const swatches = c => `<div class="sw" role="group" aria-label="Color">${S.COL.map(q => `<button data-col="${q.k}" style="--c:${q.h}" aria-label="${q.k}" title="${q.k}" aria-pressed="${c === q.k}"></button>`).join('')}</div>`;
const nf = (f, l, v, st) => `<label class="num" for="n-${f}">${l}<input type="number" inputmode="decimal" id="n-${f}" data-f="${f}" step="${st || 1}" value="${+(+v).toFixed(2)}"></label>`;
const actB = (k, i, l, dis) => `<button data-a="${k}" ${dis ? 'disabled' : ''}>${ico(i)}${l}</button>`;
function render() {
  const L = A.picked(), box = $('#insp'), act = document.activeElement, fid = act && box.contains(act) ? act.id : null;
  if (!L.length) {
    const L2 = A.nodes; box.innerHTML = L2.length ? `<div class="nom"><input id="proy" value="${esc(A.name)}" placeholder="Sin nombre" aria-label="Nombre del diseño" maxlength="60"></div><p class="guia">Toca una pieza en la vista 3D o en la lista para cambiarla.</p>
      <ul class="lista">${L2.slice().reverse().map(n => { const s = S.sizeNow(n), c = n.t === 'gen' || n.t === 'group' ? null : S.colOf(n.col).h; return `<li><button data-pick="${n.id}"><i class="${n.hole ? 'ag' : ''}" style="--c:${c || 'conic-gradient(#e8302a,#ffc81f,#2fa84f,#1f6feb,#e8302a)'}"></i>${esc(nameOf(n))}<small>${s.map(x => mm(x, 0)).join(' × ')}</small></button></li>`; }).join('')}</ul>
      <div class="par"><button class="btn" data-a="todo">Elegir todo</button><button class="btn mal" data-a="vaciar">Vaciar la cama</button></div>${ajustes()}` : `<h2 style="margin:4px 0 8px">La cama está vacía</h2><p class="guia">${self.claude ? 'Elige una forma, dibuja algo o pídeselo a Claude' : 'Elige una forma o dibuja algo'}. Todo aparece dentro del cubo de 120 mm, que es lo que tu JOY puede imprimir.</p><p class="guia">Para hacer un agujero, pon una forma encima de otra y márcala como «Agujero».</p>${ajustes()}`;
  } else if (L.length > 1) {
    const br = L.every(n => n.t === 'brick'), col = L.every(n => n.col === L[0].col) ? L[0].col : ''; box.innerHTML = `<h2 style="margin:4px 0 12px">${L.length} piezas</h2>${br ? '' : `<div class="seg"><button data-hole="0" aria-pressed="${L.every(n => !n.hole)}">Sólido</button><button data-hole="1" aria-pressed="${L.every(n => n.hole)}">Agujero</button></div>`}<div class="f">${swatches(col)}</div>
      <div class="acc6">${actB('group', 'grupo', 'Agrupar')}${actB('dup', 'copiar', 'Duplicar')}${actB('alx', 'centro', 'Alinear en X')}${actB('aly', 'centro', 'Alinear en Y')}${actB('cen', 'centro', 'Centrar')}${actB('bed', 'cama', 'A la cama')}${actB('del', 'basura', 'Borrar')}</div>`;
  } else {
    const n = L[0], s = S.sizeNow(n), b = S.bounds(n), tb = n.t === 'brick', br = S.rejilla(n), multi = n.t === 'gen' || n.t === 'group', opts = optHTML(n);
    box.innerHTML = `<div class="nom"><input id="nom" value="${esc(nameOf(n))}" aria-label="Nombre de la pieza" maxlength="40"></div>
      ${tb ? '' : `<div class="seg"><button data-hole="0" aria-pressed="${!n.hole}">Sólido</button><button data-hole="1" aria-pressed="${n.hole}">Agujero</button></div>`}
      ${n.hole ? '' : `<div class="f">${swatches(n.col)}${n.t === 'gen' && n.col ? '<button class="flat" data-col="" style="margin-top:4px;padding:0">Volver a sus colores</button>' : ''}</div>`}
      ${opts ? `<div class="f">${opts}</div>` : ''}
      ${tb ? `<div class="f">${n.o.kind === 'rueda' ? '<p class="guia">Se imprime tumbada y el eje entra a presión en su centro.</p>' : n.o.kind === 'eje' ? '<p class="guia">Gira dentro de los bloques con agujeros. Pon una rueda en cada punta.</p>' : ''}${holg()}</div>` : S.fijo(n) ? `<div class="f"><p class="guia">Mide ${mm(s[0])} × ${mm(s[1])} × ${mm(s[2])} mm. Los bloques no se cambian de tamaño: dejarían de encajar.</p>${holg()}</div>` : `<div class="f"><h3>Tamaño en mm</h3><div class="tri">${nf('s0', 'Ancho', s[0])}${nf('s1', 'Fondo', s[1])}${nf('s2', 'Alto', s[2])}</div>${tick('l-ock', 'Mantener la proporción', A.lock(n))}</div>`}
      <div class="acc6">${actB('dup', 'copiar', 'Duplicar')}${br ? actB('g90', 'girar', 'Girar') : tb ? actB('pie', 'girar', n.o.kind === 'eje' ? 'Girar' : n.r[1] ? 'Tumbar' : 'De pie') : actB('mir', 'espejo', 'Espejo')}${actB('cen', 'centro', 'Centrar')}${actB('bed', 'cama', 'A la cama')}${multi ? actB('ungroup', 'separar', 'Separar') : ''}${actB('del', 'basura', 'Borrar')}</div>
      ${br ? '' : `<details id="d-pos" ${posOpen ? 'open' : ''}><summary>Posición y giro</summary><div class="tri">${nf('c0', 'X (lado)', (b[0] + b[3]) / 2)}${nf('c1', 'Y (fondo)', (b[1] + b[4]) / 2)}${nf('z', 'Z (altura)', b[2])}</div><div class="tri" style="margin-top:8px">${nf('r0', 'Giro X °', n.r[0], 15)}${nf('r1', 'Giro Y °', n.r[1], 15)}${nf('r2', 'Giro Z °', n.r[2], 15)}</div><div class="g90"><button class="btn" data-q="0">X 90°</button><button class="btn" data-q="1">Y 90°</button><button class="btn" data-q="2">Z 90°</button></div></details>`}`;
    const d = $('#d-pos'); if (d) d.ontoggle = () => { posOpen = d.open; };
  }
  if (fid) { const e = document.getElementById(fid); if (e) e.focus({ preventScroll: true }); }
}
let posOpen = !A.small();
const holg = () => slider('o-holgura', 'Holgura de los bloques', A.pref.holgura, 0, .3, .01, mm(A.pref.holgura, 2) + ' mm') + '<p class="guia" style="font-size:14px">Súbela si entran duros y bájala si se sueltan. Vale para todos.</p>';
const ajustes = () => `<details><summary>Ajustes de edición</summary>${select('p-snap', 'Las piezas se mueven de', A.pref.snap, [[.1, '0,1 mm'], [.5, '0,5 mm'], [1, '1 mm'], [5, '5 mm']])}<div style="margin-top:6px">${holg()}</div></details>`;
function live() { // actualiza los números sin rehacer el panel
  const L = A.picked(); if (L.length !== 1) return; const n = L[0], s = S.sizeNow(n), b = S.bounds(n), v = { s0: s[0], s1: s[1], s2: s[2], c0: (b[0] + b[3]) / 2, c1: (b[1] + b[4]) / 2, z: b[2], r0: n.r[0], r1: n.r[1], r2: n.r[2] };
  for (const k in v) { const e = $('#n-' + k); if (e && e !== document.activeElement) e.value = +v[k].toFixed(2); } if (n.t === 'brick') for (const [k, , a, , , u, fn] of OPT.brick(n)) { const e = $('#o-' + k); if (e && typeof a === 'number') { e.value = n.o[k]; e.parentNode.querySelector('output').textContent = fmt(u, n.o[k], fn); } }
}
A.listen('live', live); A.listen('sel', render); A.listen('ready', live); A.listen('change', () => { if (!A.sel.size && !A.drag && !$('#insp').contains(document.activeElement)) render(); });

const box = $('#insp');
box.addEventListener('input', e => {
  const t = e.target, n = A.picked()[0], k = t.dataset.o; if (t.id === 'nom') { if (n) n.name = t.value; return; } if (t.id === 'proy') { A.name = t.value; return; }
  if (k === 'holgura') { A.pref.holgura = +t.value; A.savePref(); t.parentNode.querySelector('output').textContent = mm(+t.value, 2) + ' mm'; clearTimeout(ht); ht = setTimeout(() => A.sync(), 200); return; }
  if (!k || !n || t.id[0] !== 'o') return; const v = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value;
  if (t.type === 'range') { const q = n.t === 'gen' ? LIB.find(l => l.id === n.o.g).params.find(p => p.k === k) : null, o = q ? null : (OPT[n.t] ? OPT[n.t](n) : []).find(p => p[0] === k); t.parentNode.querySelector('output').textContent = q ? fmt(q.u, v) : o ? fmt(o[5], v, o[6]) : v; }
  setOpt(n, k, v); clearTimeout(ot); ot = setTimeout(() => { A.sync(); live(); }, n.t === 'gen' || t.type === 'text' ? 170 : 0);
});
let ot = 0, ht = 0;
box.addEventListener('change', e => {
  const t = e.target, n = A.picked()[0]; if (t.id === 'p-snap') { A.pref.snap = +t.value; A.savePref(); return; } if (t.id === 'l-ock' && n) { n.lock = t.checked; A.commit(); return; }
  if (t.dataset.f && n) { setNum(n, t.dataset.f, parseFloat(String(t.value).replace(',', '.'))); A.commit(); A.sync(); live(); return; } if (t.dataset.o || t.id === 'nom' || t.id === 'proy') { A.commit(); setTimeout(() => A.commit(), 400); }
});
function setNum(n, f, v) {
  if (!isFinite(v)) { render(); return; } const b = S.bounds(n), i = +f[1];
  if (f[0] === 's') { v = K.cl(v, .4, 1000); const s = S.sizeNow(n), d = { s, c: n.c.slice(), r: n.r, b, side: [1, 1, 1] }; if (A.lock(n)) A.resize(n, s.map(x => x * v / s[i]), d); else { const q = s.slice(); q[i] = v; A.resize(n, q, d); } }
  else if (f[0] === 'c') n.c[i] += v - (b[i] + b[i + 3]) / 2; else if (f === 'z') n.c[2] += v - b[2]; else { const z = b[2]; n.r = n.r.slice(); n.r[i] = v; n.c[2] += z - S.bounds(n)[2]; }
}
const paint = (n, c) => { if (n.t === 'group') n.kids.forEach(k => paint(k, c)); else n.col = c || (n.t === 'gen' ? null : n.col); };
box.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const L = A.picked();
  if (t.dataset.pick) return A.select([t.dataset.pick]);
  if (t.dataset.hole !== undefined) return A.edit(L2 => L2.forEach(n => { if (n.t !== 'brick') n.hole = t.dataset.hole === '1'; }));
  if (t.dataset.col !== undefined) { if (t.dataset.col) { A.pref.col = t.dataset.col; A.savePref(); } return A.edit(L2 => L2.forEach(n => paint(n, t.dataset.col))); }
  if (t.dataset.q) { const i = +t.dataset.q, Q = [0, 0, 0]; Q[i] = 90; return A.edit(L2 => L2.forEach(n => { const z = S.bounds(n)[2]; n.r = K.euler(K.mul(K.rot(Q), K.rot(n.r))); n.c[2] += z - S.bounds(n)[2]; })); }
  const a = t.dataset.a; if (!a) return;
  ({ dup: A.dup, del: A.remove, group: A.group, ungroup: A.ungroup, cen: () => A.edit(A.center), bed: () => A.edit(A.toBed), pie: () => A.edit(L2 => { const n = L2[0], z = S.bounds(n)[2]; n.r = n.o.kind === 'eje' ? [0, 0, (n.r[2] + 90) % 180] : n.r[1] ? [0, 0, 0] : [0, 90, 0]; n.c[2] += z - S.bounds(n)[2]; }), mir: () => A.edit(L2 => L2.forEach(n => { const m = (n.mir || [0, 0, 0]).slice(); m[0] = m[0] ? 0 : 1; n.mir = m; })), g90: () => A.edit(L2 => { const n = L2[0]; n.r = [0, 0, (n.r[2] + 90) % 360]; const z = n.c[2]; A.brickPlace(n, n.c[0], n.c[1]); n.c[2] = Math.max(z, n.c[2]); }),
    alx: () => A.edit(L2 => align(L2, 0)), aly: () => A.edit(L2 => align(L2, 1)), todo: () => A.select(A.nodes.map(n => n.id)), vaciar: () => { const old = A.nodes; A.load([], { fresh: true, name: '' }); if (old.length) A.toast('Cama vacía.', ['Deshacer', () => A.go(-1)]); } })[a](); void L;
});
const align = (L, i) => { const b = S.boundsAll(L), m = (b[i] + b[i + 3]) / 2; L.forEach(n => { const q = S.bounds(n); n.c[i] += m - (q[i] + q[i + 3]) / 2; }); };

/* ── Dibujar con el dedo ── */
function draw() {
  A.dialog('Dibuja una figura', `<div class="pz"><canvas id="pad" width="810" height="600" aria-label="Zona de dibujo"></canvas><span id="pz-t">Dibuja aquí con el dedo o el ratón</span></div>
    <div class="tri">${slider('d-gr', 'Trazo', 34, 12, 90, 2, 'medio')}${slider('d-w', 'Ancho', 70, 15, 116, 1, '70 mm')}${slider('d-h', 'Alto', 4, 1, 40, .5, '4 mm')}</div><label class="tick"><input type="checkbox" id="d-fill" checked><span>Rellenar por dentro</span></label>
    <footer><button class="btn" id="d-undo">${ico('atras')}Quitar trazo</button><button class="btn" id="d-clr">Borrar todo</button><button class="go" id="d-ok">Añadir a la cama</button></footer>`, d => {
    const c = $('#pad', d), x = c.getContext('2d', { willReadFrequently: true }), T = []; let cur = null; const w = () => +$('#d-gr', d).value;
    const paintAll = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, 810, 600); x.strokeStyle = x.fillStyle = '#0d2536'; x.lineCap = x.lineJoin = 'round'; for (const t of T) { x.lineWidth = t.w; x.beginPath(); t.p.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); if (t.p.length === 1) x.lineTo(t.p[0][0] + .1, t.p[0][1]); x.stroke(); } $('#pz-t', d).hidden = T.length > 0; }; paintAll();
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 810, (e.clientY - r.top) / r.height * 600]; };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); cur = { w: w(), p: [at(e)] }; T.push(cur); paintAll(); }; c.onpointermove = e => { if (!cur) return; const p = at(e), l = cur.p[cur.p.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 3) { cur.p.push(p); paintAll(); } }; c.onpointerup = c.onpointercancel = () => { cur = null; }; c.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    $('#d-undo', d).onclick = () => { T.pop(); paintAll(); }; $('#d-clr', d).onclick = () => { T.length = 0; paintAll(); };
    d.oninput = e => { if (e.target.type === 'range') { const v = +e.target.value; e.target.parentNode.querySelector('output').textContent = e.target.id === 'd-gr' ? (v < 24 ? 'fino' : v < 50 ? 'medio' : 'grueso') : mm(v) + ' mm'; } };
    $('#d-ok', d).onclick = () => { if (!T.length) return A.toast('Dibuja algo primero.'); const D = x.getImageData(0, 0, 810, 600).data, a = new Float32Array(810 * 600); for (let i = 0; i < a.length; i++) a[i] = 1 - (D[i * 4] - 13) / 242; const fill = $('#d-fill', d).checked, P = polysOf(a, 810, 600, .5, fill, 60); d.oninput = null; const W = +$('#d-w', d).value, H = +$('#d-h', d).value; d.close(); addPolys(P, W, H, 'Dibujo'); };
  });
}
function polysOf(a, w, h, th, fill, min) { let P = K.nest(K.trace(a, w, h, th, .7)).filter(p => Math.abs(K.areaOf(p.outer)) > min); if (fill) P = P.map(p => ({ outer: p.outer, holes: [] })); else P.forEach(p => { p.holes = p.holes.filter(q => Math.abs(K.areaOf(q)) > min / 2); }); const f = l => l.map(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); return P.map(p => ({ outer: f(p.outer), holes: p.holes.map(f) })); }
function addPolys(P, W, H, name, extra) {
  if (!P.length) return A.toast('No he encontrado ninguna figura. Prueba con más contraste.'); let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const p of P) for (const [x, y] of p.outer) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); e = Math.max(e, y); }
  const k = W / Math.max(c - a, 1), D = (e - b) * k, f = D > 118 ? 118 / D : 1; A.show('crear'); put({ id: S.nid(), t: extra === 'rim' ? 'rim' : 'poly', s: [W * f, D * f, H], c: [0, 0, 0], r: [0, 0, 0], hole: false, col: A.pref.col, o: extra === 'rim' ? { polys: P, g: 1.4 } : { polys: P }, name });
}

/* ── Imagen → silueta, cortador o relieve ── */
let imgMode = 'sil'; const pickImg = m => { imgMode = m; $('#file-img').click(); };
$('#file-img').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const b = await createImageBitmap(f); image(b); } catch (x) { A.toast('No he podido abrir esa imagen. Prueba con JPG o PNG.'); } };
function image(bmp) {
  const k = Math.min(1, 520 / Math.max(bmp.width, bmp.height)), w = Math.max(8, Math.round(bmp.width * k)), h = Math.max(8, Math.round(bmp.height * k)), c0 = document.createElement('canvas'); c0.width = w; c0.height = h; const x0 = c0.getContext('2d', { willReadFrequently: true }); x0.fillStyle = '#fff'; x0.fillRect(0, 0, w, h); x0.drawImage(bmp, 0, 0, w, h); const D = x0.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (D[i * 4] * .3 + D[i * 4 + 1] * .59 + D[i * 4 + 2] * .11) / 255;
  const blur = src => { const t = new Float32Array(src.length), o = new Float32Array(src.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = x ? x - 1 : 0, r = x < w - 1 ? x + 1 : x; t[y * w + x] = (src[y * w + l] + 2 * src[y * w + x] + src[y * w + r]) / 4; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = y ? y - 1 : 0, q = y < h - 1 ? y + 1 : y; o[y * w + x] = (t[u * w + x] + 2 * t[y * w + x] + t[q * w + x]) / 4; } return o; }, G = blur(blur(g));
  let s = 0; for (const v of G) s += v; const mean = K.cl(s / G.length * .8, .25, .75);
  A.dialog('De imagen a pieza', `<div class="seg" id="im-m"><button data-m="sil">Silueta</button><button data-m="cor">Cortador</button><button data-m="rel">Relieve</button></div><canvas id="im-c" width="${w}" height="${h}"></canvas><p class="guia" id="im-t"></p>
    <div class="tri" id="im-s">${slider('d-th', 'Umbral', mean.toFixed(2), .05, .95, .01, Math.round(mean * 100) + ' %')}${slider('d-w', 'Ancho', 80, 15, 118, 1, '80 mm')}${slider('d-h', 'Alto', 4, 1, 30, .2, '4 mm')}</div><div style="display:flex;gap:0 20px;flex-wrap:wrap"><label class="tick"><input type="checkbox" id="d-inv"><span>Invertir</span></label><label class="tick" id="im-f"><input type="checkbox" id="d-fill"><span>Rellenar por dentro</span></label></div><footer><button class="btn" id="im-o">Otra imagen</button><button class="go" id="im-ok">Añadir</button></footer>`, d => {
    const c = $('#im-c', d), x = c.getContext('2d'), v = q => +$('#d-' + q, d).value; let m = imgMode;
    const show = () => { const inv = $('#d-inv', d).checked, th = v('th'), im = x.createImageData(w, h); for (let i = 0; i < G.length; i++) { const q = m === 'rel' ? (inv ? 1 - g[i] : g[i]) * 255 : (inv ? G[i] > th : G[i] < th) ? 0 : 1; const o = i * 4; if (m === 'rel') { im.data[o] = im.data[o + 1] = im.data[o + 2] = q; } else { im.data[o] = q ? 214 : 13; im.data[o + 1] = q ? 238 : 37; im.data[o + 2] = q ? 252 : 54; } im.data[o + 3] = 255; } x.putImageData(im, 0, 0); };
    const mode = q => { m = q; $$('#im-m button', d).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === q)); $('#im-t', d).textContent = { sil: 'Lo oscuro se convierte en una figura plana con grosor.', cor: 'Hace un aro con la forma del contorno, para cortar plastilina.', rel: 'Una placa de pie que enseña la foto al ponerla a contraluz: lo oscuro sale más grueso.' }[q]; $('#d-th', d).parentNode.hidden = q === 'rel'; $('#im-f', d).hidden = q !== 'sil'; $('#d-h', d).parentNode.querySelector('span').textContent = q === 'rel' ? 'Grosor' : 'Alto'; const H = $('#d-h', d); H.max = q === 'rel' ? 6 : 30; H.value = q === 'rel' ? 3 : q === 'cor' ? 14 : 4; H.parentNode.querySelector('output').textContent = mm(+H.value) + ' mm'; show(); };
    $('#im-m', d).onclick = e => { const b = e.target.closest('button'); if (b) mode(b.dataset.m); }; d.oninput = e => { if (e.target.type === 'range') e.target.parentNode.querySelector('output').textContent = e.target.id === 'd-th' ? Math.round(e.target.value * 100) + ' %' : mm(+e.target.value) + ' mm'; show(); }; $('#im-o', d).onclick = () => { d.close(); pickImg(m); };
    $('#im-ok', d).onclick = () => {
      const inv = $('#d-inv', d).checked, W = v('w'), H = v('h'), th = v('th'), fill = $('#d-fill', d).checked; d.oninput = null; d.close();
      if (m === 'rel') { let ww = W, hh = W * h / w; if (hh > 116) { ww = 116 * w / h; hh = 116; } const nx = Math.min(260, Math.round(ww / .42)), ny = Math.max(4, Math.round(nx * h / w)), Z = new Float32Array(nx * ny), base = .8, rng = Math.max(.6, H - base); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const X = i / (nx - 1) * (w - 1), Y = j / (ny - 1) * (h - 1), a = X | 0, b = Y | 0, fx = X - a, fy = Y - b, p = (q, r) => g[Math.min(h - 1, r) * w + Math.min(w - 1, q)], q = (p(a, b) * (1 - fx) + p(a + 1, b) * fx) * (1 - fy) + (p(a, b + 1) * (1 - fx) + p(a + 1, b + 1) * fx) * fy; Z[j * nx + i] = (inv ? q : 1 - q) * rng; } const n = A.meshNode(K.relief(Z, nx, ny, ww, base), 'Foto en relieve', 'blanco'); A.show('crear'); put(n); A.toast('Imprímela así, de pie, con relleno al 100 % y capas de 0,12 mm.'); return; }
      const a = new Float32Array(G.length); for (let i = 0; i < a.length; i++) a[i] = inv ? G[i] : 1 - G[i]; const P = polysOf(a, w, h, inv ? th : 1 - th, fill || m === 'cor', w * h * .0006); addPolys(P, W, H, m === 'cor' ? 'Cortador' : 'Silueta', m === 'cor' ? 'rim' : null);
    }; mode(m);
  });
}

A.listen('init', () => { palette(); seg('pal'); render(); });
})();

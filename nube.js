/* nube.js — Claude (buscar y crear), descargas, Mis modelos e instalación.
   Cada parte aparece solo si esta vista la permite; sin ellas el resto funciona igual. */
(function () {
'use strict';
const { K, S, App: A, LIB } = self, { $, $$, esc, ico, mm } = A, use = n => self.claude && claude.use ? claude.use(n).catch(() => null) : Promise.resolve(null);
let sample = null, dl = null, db = null, uid = null, dict = null, canImg = false; A.canSearch = false;

/* ── Descargar ── */
A.save = async (name, data) => {
  const blob = new Blob([data], { type: 'application/octet-stream' }), kb = blob.size / 1024;
  if (self.TallerAndroid) return enAndroid(name, blob);
  if (!dl) { if (self.claude) return A.toast('Esta vista no deja guardar archivos. Abre la app en el navegador o en la app de Claude.'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return A.toast('Descargado: ' + name); }
  try { await dl.save({ filename: name, data: blob }); A.toast('Guardado «' + name + '» (' + (kb > 1024 ? mm(kb / 1024) + ' MB' : Math.ceil(kb) + ' KB') + '). Ábrelo desde la app X-MAKER.'); }
  catch (e) { const m = { declined: null, rate_limited: 'Espera unos segundos y vuelve a pulsar.', too_large: 'El archivo es demasiado grande para guardarlo desde aquí.', host_unavailable: 'Esta app no puede guardar archivos. Abre el taller en el navegador.' }[e && e.code]; if (m !== null) A.toast(m || 'No se ha podido guardar. Vuelve a intentarlo.'); }
};

/* App de Android: el archivo pasa en trozos, de un tamaño múltiplo de 3 para poder unirlos en base64, y se guarda en Descargas */
async function enAndroid(name, blob) {
  const P = self.TallerAndroid, T = 3 * 262144;
  try { P.empezar(); for (let i = 0; i < blob.size; i += T) P.trozo(b64(new Uint8Array(await blob.slice(i, i + T).arrayBuffer()))); const r = P.guardar(name); if (!r) throw new Error('no guardado'); if (r !== '?') A.guardado(r, 'Descargas, carpeta Taller JOY'); } // «?»: Android está preguntando dónde
  catch (e) { console.error(e); A.toast('No se ha podido guardar. Mira si queda sitio en el móvil.'); }
}
A.guardado = (name, donde) => A.toast('Guardado «' + name + '»' + (donde ? ' en ' + donde : '') + '.', ['Compartir', () => self.TallerAndroid.compartir()]);

/* ── Mensajes de error de Claude ── */
A.why = (e, k) => ({ not_granted: 'Has dicho que no a usar Claude aquí. Recarga la página si cambias de idea.', sampling_disabled: 'Claude no está disponible en esta cuenta.', rate_limited: e.reason === 'usage_limit' ? 'Has llegado al límite de uso de Claude. Vuelve a probar más tarde.' : 'Demasiadas peticiones seguidas. Espera un minuto y prueba otra vez.', session_expired: 'Tu sesión ha caducado. Vuelve a entrar en Claude.', refused: 'Claude no puede ayudar con eso. Prueba con otra idea.', image_rejected: 'Esa imagen no sirve. Usa una foto JPG o PNG más pequeña.', prompt_too_large: 'Hay demasiadas piezas para mandarlas a Claude. Agrupa algunas o empieza de nuevo.' })[e && e.code] || (k === 'buscar' ? 'La búsqueda no ha salido bien. Inténtalo otra vez o entra en una de estas webs.' : 'No ha salido bien. Inténtalo otra vez o explícalo con otras palabras.');

/* ── Buscar en internet ── solo se enseñan páginas que han salido de verdad en la búsqueda */
const HOST = { 'printables.com': 'Printables', 'makerworld.com': 'MakerWorld', 'thingiverse.com': 'Thingiverse', 'cults3d.com': 'Cults3D', 'myminifactory.com': 'MyMiniFactory', 'thangs.com': 'Thangs', 'yeggi.com': 'Yeggi', 'stlfinder.com': 'STLFinder', 'crealitycloud.com': 'Creality Cloud', '3dsearch.net': '3DSearch', 'cgtrader.com': 'CGTrader', 'pinshape.com': 'Pinshape', 'grabcad.com': 'GrabCAD', 'makeronline.com': 'MakerOnline', 'nih.gov': 'NIH 3D', 'si.edu': 'Smithsonian', 'nasa.gov': 'NASA', 'tinkercad.com': 'Tinkercad', 'sketchfab.com': 'Sketchfab' };
const hostOf = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname.replace(/^www\./, '') : null; } catch (e) { return null; } }, keyU = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/(files|comments|remixes|makes|#.*)?$/, '').replace(/^\/(en|es|de|fr|it|pt|ja|ko|zh)\//, '/').toLowerCase(); } catch (e) { return ''; } };
const siteOf = h => { const k = Object.keys(HOST).find(q => h === q || h.endsWith('.' + q)); return k ? HOST[k] : h; };
A.webSearch = async (q, en, signal) => {
  const r = await sample(`Busca en la web modelos 3D para imprimir de: «${q}»${en && en !== q ? ` (en inglés: "${en}")` : ''}.
Son para una impresora pequeña e infantil, la X-MAKER JOY: cama de 120 × 120 mm, 120 mm de alto, un solo color de PLA y sin cama caliente. Prefiero modelos gratuitos, sencillos, que se impriman sin soportes y que quepan o se puedan reducir.
Busca en printables.com, makerworld.com, thingiverse.com, cults3d.com, myminifactory.com y thangs.com, con dos o tres búsquedas en inglés. Nada de armas ni contenido para adultos.
Responde SOLO con líneas JSON, sin vallas de código ni texto alrededor, una por modelo, de 4 a 8, las mejores primero:
{"titulo":"nombre del modelo","url":"dirección exacta de la página del modelo tal como sale en los resultados","gratis":true,"por_que":"una frase corta en español: qué es, su tamaño si lo dice y si hay que reducirlo"}
"gratis" es true, false o null si no lo sabes. No inventes direcciones ni medidas: usa solo páginas que hayas visto en los resultados. Si no hay páginas de modelos sueltos, pon colecciones o categorías que sí hayan salido.`, { webSearch: true, signal, cache: { gcTime: 36e5 } });
  const src = new Map((r.sources || []).filter(x => x && x.url).map(x => [keyU(x.url), x])), out = [], seen = new Set();
  for (const l of lines(r.text)) { const h = l.url && hostOf(l.url), k = keyU(l.url); if (!h || seen.has(k)) continue; let u = l.url; if (src.size) { if (!src.has(k)) { const m = [...src.keys()].find(s => s.length > h.length + 4 && (s.startsWith(k + '-') || k.startsWith(s + '-') || s.startsWith(k + '/') )); if (!m) continue; u = src.get(m).url; } } seen.add(k); out.push({ t: String(l.titulo || 'Modelo').slice(0, 120), url: u, site: siteOf(h), free: l.gratis === true ? true : l.gratis === false ? false : null, why: String(l.por_que || '').slice(0, 220) }); }
  if (!out.length) for (const x of src.values()) { const h = hostOf(x.url); if (h && siteOf(h) !== h && out.length < 8) out.push({ t: String(x.title || siteOf(h)).slice(0, 120), url: x.url, site: siteOf(h), free: null, why: 'Ha salido en la búsqueda. Mira allí el tamaño y el precio.' }); }
  return out;
};
const lines = t => { const L = []; for (let l of String(t || '').split('\n')) { l = l.trim().replace(/^```\w*|```$/g, '').replace(/,$/, ''); if (l[0] !== '{') continue; try { L.push(JSON.parse(l)); } catch (e) { /* línea a medias */ } } if (!L.length) { const a = String(t || '').indexOf('['), b = String(t || '').lastIndexOf(']'); if (a >= 0 && b > a) try { const q = JSON.parse(t.slice(a, b + 1)); if (Array.isArray(q)) return q.filter(x => x && typeof x === 'object'); } catch (e) { /* no era una lista */ } } return L; };
A.lines = lines;

/* ── Crear con Claude ── */
const FORMAS = `box {r: radio de las esquinas verticales, all:true redondea todas las aristas}
cyl {n: lados, sin n es redondo; b: borde suavizado} · cone {k: ancho de la punta de 0 a 1} · pyr {n: lados, k} · prism {n: lados}
sphere · dome media esfera, plana abajo · egg más estrecho arriba · capsule cilindro de extremos redondos
torus {g: grosor} tumbado · tube {g: pared} · half medio cilindro tumbado a lo largo de Y, plano abajo · arch puerta de arco de pie que atraviesa en Y
wedge cuña que sube hacia +Y · roof tejado con la cumbre a lo largo de Y
star {n: puntas, k: gordura 0.2-0.9} · heart · moon · drop · cloud · cross {k} · arrow apunta a +X · bolt · gear {n: dientes, hole: radio del agujero en mm} (planas, vistas desde arriba)
spring {n: vueltas, g: grosor} · vase hueco {n: ondas, twist: grados, top: boca 0.5-2, bulge: panza 0-0.5, g: pared}
text {txt: texto, f: "gorda"|"redonda"|"comic"|"cursiva"|"cartel"|"pixel", up: true si las letras van de pie mirando al frente}; en s pon [ancho, fondo, alto] ya con esa postura
poly silueta con grosor {pts: [[x,y],…] en mm, curve: true para suavizar, up: true para ponerla de pie mirando al frente, top: tamaño de arriba}
rev torno {pts: [[radio, altura],…] de abajo arriba, curve: true para suavizar}`;
const COLS = S.COL.map(c => c.k).join(', ');
const PROMPT = `Eres quien diseña piezas en una app para la impresora 3D infantil X-MAKER JOY. Imprime en un volumen de 120 × 120 × 120 mm, con boquilla de 0,4 mm y PLA, sin cama caliente. La pieza se construye sumando y restando formas sencillas.

Responde SOLO con líneas JSON válidas, sin vallas de código y sin nada más. Primera línea:
{"nombre":"nombre corto","nota":"una frase útil para quien lo va a usar o pintar"}
Después, una línea por forma:
{"t":"forma","s":[ancho X, fondo Y, alto Z],"at":[x, y, z],"r":[giroX, giroY, giroZ],"col":"color","hole":false,"o":{opciones},"n":"qué es"}

- Todo en milímetros. "s" es el tamaño antes de girar.
- "at": x e y son el centro de la forma ya girada; z es la altura de su punto MÁS BAJO ya girada. El centro de la cama es 0,0. X va de -60 (izquierda) a 60 (derecha), Y de -60 (delante, desde donde se mira) a 60 (detrás) y Z de 0 a 120.
- "r" en grados: gira primero en X, luego en Y, luego en Z. Omítelo si es 0.
- "hole": true resta esa forma de todas las demás. Haz que los agujeros sobresalgan 1 mm por fuera.
- Colores: ${COLS}. Son para distinguir partes en pantalla.

Formas y opciones de "o":
${FORMAS}

Para que se imprima bien:
- La pieza se apoya en z = 0 con una base ancha y plana. Nada flota: cada parte se mete al menos 1 mm en la que la sostiene.
- Paredes y patas de 2 mm o más; detalles como ojos o botones, de 1,5 mm o más de relieve.
- Evita partes que salgan en horizontal sin apoyo; mejor en pendiente de 45°.
- En la "nota" no hables de soportes ni de tiempos: eso lo calcula la app.
- La cara mira hacia delante (Y negativa). Cuida las proporciones y la simetría: usa de 8 a 40 formas y que se reconozca a la primera.
- Todo junto mide como mucho 116 mm en cada eje. Si no dicen tamaño, entre 50 y 90 mm.
- Es para niños: nada de armas ni contenido adulto. Si lo piden, responde solo la primera línea con una "nota" que proponga otra idea.

Ejemplo de sintaxis (una seta):
{"nombre":"Seta","nota":"Queda bien con lunares blancos pintados encima."}
{"t":"cyl","s":[30,30,4],"at":[0,0,0],"col":"verde","o":{"b":1},"n":"base"}
{"t":"rev","s":[22,22,34],"at":[0,0,3],"col":"blanco","o":{"pts":[[0,0],[11,0],[8,14],[11,34],[0,34]],"curve":true},"n":"pie"}
{"t":"dome","s":[56,56,30],"at":[0,0,34],"col":"rojo","n":"sombrero"}`;
const BLOQUES = `Construye con bloques encajables de 8 mm por botón, como los de construcción. Responde SOLO con líneas JSON válidas, sin vallas de código. Primera línea:
{"nombre":"nombre corto","nota":"una frase para quien lo va a montar"}
Después, una línea por bloque, de abajo arriba:
{"b":[ancho, fondo, alto],"en":[columna, fila, nivel],"col":"color","tipo":"recto"}

- "ancho" (X) y "fondo" (Y) en botones, de 1 a 8. "alto" en placas: 3 es un bloque normal, 1 una placa.
- "en" es la esquina delantera izquierda de abajo. Columna y fila de -7 a 6, con el centro en 0. "nivel" en placas desde 0: encima de un bloque de alto 3 en el nivel 0 va el nivel 3.
- "tipo", con el "alto" en placas y el "fondo" que admite cada uno:
  "recto" · "liso" (sin botones arriba) · "esquina" (forma de L: ocupa la columna izquierda y la fila de delante) · "redondo" (esquinas redondeadas)
  "cilindro" · "cono" (alto 2 o más; con 4 × 4 o más y medida par tiene 4 botones arriba, si no uno en el centro) · "cupula" (media bola, sin botones). Los tres son redondos: ancho = fondo
  "rampa" (baja hacia delante; fondo 2 o más; solo tiene botones en la fila de atrás) · "tejado" (dos aguas, cumbre a lo ancho, fondo 2 o más, sin botones) · "invertida" (se apoya solo en la fila de atrás y vuela hacia delante; fondo 2 con alto 3, fondo 3 con alto 6)
  "arco" (fondo 3 o más, alto 3 o más; solo se apoya en los extremos; con alto 9 sirve de puerta) · "ventana" (ancho 2 a 8, fondo 1, alto 6 a 15) · "valla" (fondo 1, alto 6, sin botones)
  "ala-izq" y "ala-der" (placa con el lado izquierdo o derecho cortado en diagonal: por delante queda de un botón; alto 1) · "agujeros" (ancho 1, alto 3) · "flor" (3 × 3, alto 1; se sujeta por el centro)
- "giro": 0, 90, 180 o 270 hacia la izquierda visto desde arriba. Una rampa con giro 180 baja hacia atrás, con 90 hacia la derecha y con 270 hacia la izquierda. Con 90 o 270, "ancho" y "fondo" se dan ya girados.
- Dos bloques no ocupan el mismo sitio. Cada bloque se apoya en al menos un botón de otro o en el suelo. Traba las juntas: no pongas una encima de otra.
- Colores: ${COLS}. Usa 3 o 4, porque se imprime un color cada vez.
- Encima de una pieza sin botones no se puede poner nada. Aprovecha los tipos especiales: hacen que se reconozca mejor.
- Máximo 14 × 14 botones y nivel 36; entre 12 y 70 bloques. Que se reconozca a la primera. El frente mira a las filas negativas.
- Es para niños: nada de armas ni contenido adulto. Si lo piden, responde solo la primera línea con una "nota" que proponga otra idea.`;
const TYPES = new Set(['box', 'cyl', 'cone', 'pyr', 'prism', 'sphere', 'dome', 'egg', 'capsule', 'torus', 'tube', 'half', 'arch', 'wedge', 'roof', 'star', 'heart', 'moon', 'drop', 'cloud', 'cross', 'arrow', 'bolt', 'gear', 'spring', 'vase', 'text', 'poly', 'rev']), ALIAS = { cube: 'box', cubo: 'box', caja: 'box', cylinder: 'cyl', cilindro: 'cyl', esfera: 'sphere', bola: 'sphere', cono: 'cone', piramide: 'pyr', pyramid: 'pyr', texto: 'text', polygon: 'poly', poligono: 'poly', lathe: 'rev', torno: 'rev', toro: 'torus', tubo: 'tube', hemisphere: 'dome', ellipsoid: 'sphere', prisma: 'prism', estrella: 'star', corazon: 'heart', halfcyl: 'half' };
const num = (x, d) => { const v = typeof x === 'string' ? parseFloat(x) : x; return typeof v === 'number' && isFinite(v) ? v : d; };
const colK = c => { const q = String(c || '').toLowerCase().trim(); return S.COL.some(x => x.k === q) ? q : ({ marron: 'marrón', café: 'marrón', cafe: 'marrón', beige: 'madera', dorado: 'amarillo', plata: 'gris', plateado: 'gris', violeta: 'morado', lila: 'morado', cian: 'celeste', granate: 'rojo', crema: 'madera' })[q] || 'azul'; };
/* Una línea de Claude → pieza, con todo comprobado */
const toNode = A.fromClaude = l => {
  if (Array.isArray(l.b)) {
    const [n, m, h] = l.b.map(x => Math.round(num(x, 2))), [c, f, v] = (l.en || [0, 0, 0]).map(x => Math.round(num(x, 0) * 2) / 2), kind = K.TIPOS[l.tipo] && !['forma', 'rueda', 'eje'].includes(l.tipo) ? l.tipo : 'recto'; let g = ((Math.round(num(l.giro, 0) / 90) * 90) % 360 + 360) % 360, [N, M] = g % 180 ? [m, n] : [n, m];
    if ((kind === 'arco' && M < 3 && N >= 3) || ((kind === 'ventana' || kind === 'valla') && N === 1 && M > 1) || (kind === 'agujeros' && M === 1 && N > 1) || (kind === 'tejado' && M < 2 && N > 1)) { [N, M] = [M, N]; g = (g + 90) % 360; } // el largo iba en el otro sentido
    const o = K.brickOpts({ n: N, m: M, h, kind }), [w, d] = g % 180 ? [o.m, o.n] : [o.n, o.m]; return S.place({ t: 'brick', at: [(c + w / 2) * 8, (f + d / 2) * 8, Math.max(0, Math.round(v)) * 3.2], r: [0, 0, g], col: colK(l.col), o: { n: o.n, m: o.m, h: o.h, ...(kind !== 'recto' ? { kind } : {}), ...(l.tipo === 'liso' || l.liso === true ? { liso: true } : {}) }, name: 'Bloque' });
  }
  let t = String(l.t || '').toLowerCase(); t = ALIAS[t] || t; if (!TYPES.has(t)) return null; const s = (Array.isArray(l.s) ? l.s : [20, 20, 20]).map(x => K.cl(Math.abs(num(x, 20)), .4, 400)); while (s.length < 3) s.push(s[0] || 20);
  const o = {}, i = l.o && typeof l.o === 'object' ? l.o : {}; for (const k of ['r', 'n', 'b', 'k', 'g', 'twist', 'top', 'bulge', 'floor', 'hole', 'a']) if (i[k] !== undefined && typeof i[k] !== 'boolean') { const v = num(i[k]); if (v !== undefined) o[k] = v; } for (const k of ['all', 'curve', 'up', 'closed']) if (i[k]) o[k] = true;
  if (t === 'text') { o.txt = String(i.txt || l.txt || 'Hola').slice(0, 40); o.f = S.FONTS[i.f] ? i.f : 'gorda'; } if (t === 'poly' || t === 'rev') { const p = (Array.isArray(i.pts) ? i.pts : []).filter(q => Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1])).map(q => [+q[0], +q[1]]).slice(0, 220); if (p.length < (t === 'rev' ? 2 : 3)) return null; o.pts = p; }
  if (i.form === 'lados') o.form = 'lados'; const at = (Array.isArray(l.at) ? l.at : [0, 0, 0]).map(x => K.cl(num(x, 0), -200, 260)); while (at.length < 3) at.push(0);
  return S.place({ t, s: s.slice(0, 3), at, r: (Array.isArray(l.r) ? l.r : [0, 0, 0]).slice(0, 3).map(x => num(x, 0)), hole: l.hole === true, col: colK(l.col), o, name: String(l.n || '').slice(0, 40) || undefined });
};
/* Lo que hay en la cama → líneas para Claude */
const toLines = () => { const out = [], r1 = x => Math.round(x * 10) / 10, raro = n => n.t === 'brick' ? n.o.x2 || ['forma', 'rueda', 'eje'].includes(n.o.kind) : !S.isBox(n) && S.explode(n).some(raro), go = n => { if (n.t === 'mesh' || (n.o && n.o.polys) || raro(n)) { const b = S.bounds(n); out.push({ t: 'fijo', id: n.id, s: S.sizeNow(n).map(r1), at: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[2]].map(r1), n: A.nameOf(n) + ' (no se puede cambiar por dentro; para conservarla repite esta línea)' }); return; } if (!S.isBox(n)) return S.explode(n).forEach(go); if (n.t === 'brick') { const q = Math.round(n.r[2] / 90) % 2 !== 0, w = q ? n.o.m : n.o.n, d = q ? n.o.n : n.o.m; out.push({ b: [w, d, n.o.h], en: [Math.round(n.c[0] / 4 - w) / 2, Math.round(n.c[1] / 4 - d) / 2, Math.round((n.c[2] - n.s[2] / 2) / 3.2)], col: n.col, tipo: n.o.kind || (n.o.liso ? 'liso' : 'recto'), ...(n.o.kind && n.o.liso ? { liso: true } : {}), ...(n.r[2] ? { giro: n.r[2] } : {}) }); return; } const b = S.bounds(n); out.push({ t: n.t, s: n.s.map(r1), at: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[2]].map(r1), ...(n.r.some(x => x) ? { r: n.r.map(r1) } : {}), col: n.col, ...(n.hole ? { hole: true } : {}), ...(n.o && Object.keys(n.o).length ? { o: n.o } : {}), ...(n.name ? { n: n.name } : {}) }); }; A.nodes.forEach(go); return out.map(x => JSON.stringify(x)).join('\n'); };

let ctl = null, foto = null; const say = t => { $('#ai-say').textContent = t || ''; };
async function create(e) {
  e.preventDefault(); if (ctl) { ctl.abort(); return; } const ask = $('#ai-t').value.trim(); if (!ask && !foto) { $('#ai-t').focus(); return say('Escribe qué quieres crear.'); }
  const mod = $('#ai-mod').checked && A.nodes.length > 0, blk = $('#ai-blk').checked, keep = A.nodes.slice(), old = A.json(), fixed = new Map(keep.map(n => [n.id, n]));
  const text = (blk ? BLOQUES : PROMPT) + (mod ? `\n\nEsto es lo que hay ahora en la cama:\n${toLines()}\n\nHaz este cambio y devuelve la lista COMPLETA de formas que quedan, no solo las nuevas: ${ask || 'hazlo como en la foto'}` : `\n\nDiseña esto: ${ask || 'lo que se ve en la foto'}`) + (foto ? '\nLa imagen es una foto o un dibujo de lo que se quiere: respeta su forma, sus partes y sus colores.' : '');
  ctl = new AbortController(); const go = $('#ai-go'); go.textContent = 'Parar'; say('Claude está pensando la forma…'); if (A.fin) A.toggleFin(false); let done = 0, pos = 0, got = [], head = null; const eat = l => { let q; try { q = JSON.parse(l.trim().replace(/^```\w*|```$/g, '').replace(/,$/, '')); } catch (x) { return; } if (!q || typeof q !== 'object') return; if (q.nombre !== undefined || q.nota !== undefined) { head = q; return; } let n = null; try { n = q.t === 'fijo' ? fixed.get(q.id) : toNode(q); } catch (x) { console.warn(x); } if (!n) return; if (!done++) { A.nodes = []; A.sel = new Set(); } got.push(n); A.nodes = got.slice(); A.sync(); say(`${blk ? 'Bloque' : 'Pieza'} ${done}${n.name && n.name !== 'Bloque' ? ': ' + n.name : ''}…`); };
  try {
    const r = await sample(text, { signal: ctl.signal, cache: false, modelTier: $('#ai-pro').checked ? 'complex' : 'default', ...(foto ? { images: [foto] } : {}), onText: ({ text: t }) => { const k = t.lastIndexOf('\n') + 1; if (k <= pos) return; const L = t.slice(pos, k).split('\n'); pos = k; L.forEach(l => l.trim()[0] === '{' && eat(l)); } }); if (r.text.slice(pos).trim()) eat(r.text.slice(pos));
    if (!got.length) { const L = lines(r.text); L.forEach(q => eat(JSON.stringify(q))); }
    if (!got.length) { A.nodes = JSON.parse(old); A.sync(); say(head && head.nota ? String(head.nota) : 'No me ha salido ninguna pieza. Explícalo de otra forma.'); return; }
    finish(head, blk, r.truncated); $('#ai-t').value = ''; clearFoto();
  } catch (x) { if (x.code === 'cancelled') { if (got.length > 3) { finish(head, blk, true); say('Parado: te dejo lo que llevaba hecho.'); } else { A.nodes = JSON.parse(old); A.sync(); say(''); } } else { console.error(x); A.nodes = JSON.parse(old); A.sync(); say(A.why(x, 'crear')); if (x.code === 'not_granted' || x.code === 'sampling_disabled') $('#ai-go').disabled = true; } }
  finally { ctl = null; go.textContent = 'Crear'; A.emit('sel'); }
}
function finish(head, blk, cut) {
  const b = S.boundsAll(A.nodes.filter(n => !n.hole)), s = K.sizeOf(b), f = Math.min(1, 117 / Math.max(...s)); if (!blk && f < 1) { A.scaleAll(f); } const c = S.boundsAll(A.nodes.filter(n => !n.hole)), d = [-(c[0] + c[3]) / 2, -(c[1] + c[4]) / 2, -c[2]]; if (blk) { d[0] = Math.round(d[0] / 8) * 8; d[1] = Math.round(d[1] / 8) * 8; } if (A.nodes.some(n => !n.hole)) A.nodes.forEach(n => { n.c = n.c.map((x, i) => x + d[i]); });
  if (head && head.nombre) A.name = String(head.nombre).slice(0, 60); A.sel = new Set(); A.commit(); A.sync(); A.view.go(A.view.home); const z = A.nodes.length; say((cut ? 'Se ha quedado a medias. ' : '') + (head && head.nota ? String(head.nota).slice(0, 220) + ' ' : '') + `Son ${z} ${blk ? 'bloques: puedes tocarlos y cambiarlos' : 'formas: puedes tocarlas y cambiarlas'}.`); $('#ai-mod').checked = true;
}
function clearFoto() { foto = null; const e = $('#ai-img'); e.hidden = true; e.innerHTML = ''; }
function setFoto(f) { foto = f; const e = $('#ai-img'), u = URL.createObjectURL(f); e.hidden = false; e.innerHTML = `<img alt="Imagen elegida" src="${u}"><button type="button" class="flat">Quitar</button>`; $('button', e).onclick = clearFoto; say('Usaré esta imagen. Si quieres, escribe algún detalle.'); }

/* ── Mis modelos ── en la nube de la página si se puede; si no, en este navegador */
const col = () => db.collection('data/users/' + uid), local = () => A.LS.get('mis', []);
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const flow = async (u, S2) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S2)).arrayBuffer());
async function packMesh(m) { const v = Float32Array.from(m.v), t = Uint32Array.from(m.t), h = new Uint32Array([v.length, t.length]), u = new Uint8Array(8 + v.byteLength + t.byteLength); u.set(new Uint8Array(h.buffer)); u.set(new Uint8Array(v.buffer), 8); u.set(new Uint8Array(t.buffer), 8 + v.byteLength); return b64(await flow(u, new CompressionStream('deflate-raw'))); }
async function openMesh(s) { const u = await flow(un64(s), new DecompressionStream('deflate-raw')), h = new Uint32Array(u.buffer.slice(0, 8)); return { v: Float64Array.from(new Float32Array(u.buffer.slice(8, 8 + h[0] * 4))), t: new Uint32Array(u.buffer.slice(8 + h[0] * 4, 8 + h[0] * 4 + h[1] * 4)) }; }
const refs = N => { const r = new Set(), go = n => { if (n.t === 'mesh') r.add(n.o.ref); if (n.kids) n.kids.forEach(go); }; N.forEach(go); return [...r]; };
async function saveNow() {
  if (!A.nodes.length) return A.toast('No hay nada que guardar todavía.'); const name = A.name || await askName(); if (!name) return; A.name = name;
  try {
    const id = A.saved || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), scene = A.json(), R = refs(A.nodes), M = []; for (const r of R) M.push([r, await packMesh(S.MESH.get(r))]); const big = M.reduce((a, q) => a + q[1].length, 0); let img = ''; try { const r = await S.final(A.nodes, false); if (r.mesh.t.length && !A.view.dead) { const b = K.bbox(r.mesh.v), was = A.view.items; A.view.items = [{ g: A.geo(r.mesh), c: [0, 0, 0] }]; img = A.view.snap(256, 200, A.view.frame(b, 1.28, -.5, b[5] - b[2] < 14 ? .95 : .42, 1.02)); A.view.items = was; A.sync(); } } catch (x) { console.warn(x); }
    if (scene.length > 230000 || big > 4e6) return A.toast('Este diseño pesa demasiado para guardarlo aquí. Descarga su STL desde Imprimir.');
    const doc = { name, when: Date.now(), img: img.length < 30000 ? img : '', scene, parts: M.map(([r, s]) => [r, Math.ceil(s.length / 180000)]) };
    if (db && uid) { for (const [r, s] of M) for (let i = 0; i * 180000 < s.length; i++) await db.doc('data/users/' + uid + '/' + id + '/trozos/' + r + '-' + i).set({ s: s.slice(i * 180000, (i + 1) * 180000) }); await col().doc(id).set(doc); }
    else { const L = local().filter(q => q.id !== id); L.unshift({ id, ...doc, mesh: big < 1.5e6 ? M : [] }); A.LS.set('mis', L.slice(0, 40)); if (!A.LS.get('mis', []).some(q => q.id === id)) throw new Error('lleno'); }
    A.saved = id; A.toast('Guardado «' + name + '» en Mis modelos.');
  } catch (e) { console.error(e); A.toast(e.code === 'quota_exceeded' || e.message === 'lleno' ? 'No queda sitio. Borra algún modelo antiguo.' : 'No se ha podido guardar. Inténtalo otra vez.'); }
}
const askName = () => new Promise(ok => { let v = null; A.dialog('Ponle nombre', `<input class="sel" id="g-n" maxlength="60" placeholder="Mi pieza" autocomplete="off"><footer><button class="go" id="g-ok">Guardar</button></footer>`, d => { const i = $('#g-n', d), f = () => { v = i.value.trim() || 'Mi pieza'; d.close(); }; i.focus(); i.onkeydown = e => { if (e.key === 'Enter') f(); }; $('#g-ok', d).onclick = f; d.addEventListener('close', () => ok(v), { once: true }); }); });
async function mine() {
  A.dialog('Mis modelos', `<div id="m-l"><p class="espera">Cargando…</p></div><footer><button class="btn" id="m-new">Empezar uno nuevo</button><button class="go" id="m-save">Guardar lo que hay ahora</button></footer>`, d => { $('#m-save', d).onclick = async () => { d.close(); await saveNow(); }; $('#m-new', d).onclick = () => { d.close(); A.load([], { fresh: true, name: '' }); A.show('crear'); }; });
  let L; try { L = db && uid ? await Promise.race([col().get().then(q => q.docs.map(x => ({ id: x.id, ...x.data() }))), new Promise((_, no) => setTimeout(() => no(new Error('tarda')), 12000))]) : local(); } catch (e) { const b = $('#m-l'); if (b) b.innerHTML = '<p class="guia">Ahora no llego a tus modelos guardados. Prueba otra vez en un momento.</p>'; return; }
  L = L.filter(q => q.scene).sort((a, b) => b.when - a.when); const box = $('#m-l'); if (!box) return; box.innerHTML = L.length ? `<div class="mis">${L.map(q => `<div class="mio"><button data-o="${esc(q.id)}">${/^data:image\/(webp|png);base64,[\w+/=]+$/.test(q.img || '') ? `<img alt="" src="${q.img}">` : '<span class="no"></span>'}<b>${esc(q.name)}</b><span>${new Date(q.when).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</span></button><button class="ic q" data-d="${esc(q.id)}" aria-label="Borrar ${esc(q.name)}">${ico('basura')}</button></div>`).join('')}</div>` : `<p class="guia">Aún no has guardado nada. Cuando tengas un diseño que te guste, pulsa Guardar y lo encontrarás aquí${db && uid ? ', también desde el móvil' : ''}.</p>`;
  box.onclick = async e => { const o = e.target.closest('[data-o]'), d = e.target.closest('[data-d]'); if (o) { const q = L.find(x => x.id === o.dataset.o); try { await A.busy(open(q)); $('#dlg').close(); } catch (x) { console.error(x); A.toast('No he podido abrir ese modelo.'); } } else if (d) { if (!d.dataset.si) { d.dataset.si = 1; d.innerHTML = '¿Borrar?'; d.style.padding = '0 12px'; setTimeout(() => { if (d.isConnected) { delete d.dataset.si; d.innerHTML = ico('basura'); d.style.padding = ''; } }, 3500); return; } const q = L.find(x => x.id === d.dataset.d); try { if (db && uid) { for (const [r, n] of q.parts || []) for (let i = 0; i < n; i++) await db.doc('data/users/' + uid + '/' + q.id + '/trozos/' + r + '-' + i).delete(); await col().doc(q.id).delete(); } else A.LS.set('mis', local().filter(x => x.id !== q.id)); if (A.saved === q.id) A.saved = null; d.closest('.mio').remove(); L = L.filter(x => x !== q); } catch (x) { A.toast('No se ha podido borrar.'); } } };
}
async function open(q) { const N = JSON.parse(q.scene), need = new Map(q.parts || []); for (const r of refs(N)) { if (S.MESH.has(r)) continue; let s = ''; if (q.mesh) s = (q.mesh.find(m => m[0] === r) || [0, ''])[1]; else for (let i = 0; i < need.get(r); i++) s += (await db.doc('data/users/' + uid + '/' + q.id + '/trozos/' + r + '-' + i).get()).data().s; S.MESH.set(r, await openMesh(s)); } A.load(N, { name: q.name }); A.saved = q.id; A.clean = A.json(); A.show('crear'); }

/* ── Encender lo que haya ── */
A.listen('init', () => {
  $('#app').classList.toggle('sin-claude', !self.claude); // fuera de Claude no hay a quién pedírselo
  $('#ai').onsubmit = create; $('#ai-t').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !A.small()) { e.preventDefault(); $('#ai').requestSubmit(); } }; $('#b-save').onclick = saveNow; $('#b-mis').onclick = mine; $('#ai-foto').onclick = () => $('#file-ai').click(); $('#file-ai').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) setFoto(f); }; $('#ai-ej').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#ai-t').value = b.textContent; $('#ai-blk').checked = 'blk' in b.dataset; $('#ai-mod').checked = false; $('#ai-t').focus(); }; $('#ai-go').disabled = true; if (self.claude) say('Conectando con Claude…'); connect();
});
function connect() {
use('downloads').then(x => { dl = x; });
use('sample').then(async x => { sample = x; if (!x) { say('Claude no está disponible en esta vista. Todo lo demás funciona igual.'); return; } $('#ai-go').disabled = false; say(''); let c = null; try { c = await x.limits(); } catch (e) { /* límites por defecto */ } A.canSearch = !!(c && c.webSearch); canImg = !!(c && c.images); $('#ai-foto').hidden = !canImg; if (A.drawWeb) A.drawWeb(); });
Promise.all([use('db'), use('user')]).then(async ([d, u]) => { db = d; try { uid = u && await u.id(); } catch (e) { uid = null; } });
use('dictation').then(d => { dict = d; if (!d) return; const b = $('#ai-mic'), t = $('#ai-t'); b.hidden = false; let base = ''; d.onPartial(({ text }) => { t.value = base + (base && text ? ' ' : '') + text; }); d.onFinal(({ text }) => { base += base ? text : text.trimStart(); t.value = base; }); d.onState(({ state, reason }) => { b.setAttribute('aria-pressed', state !== 'idle'); if (state === 'idle' && ['unavailable', 'not_granted'].includes(reason)) b.hidden = true; }); b.onclick = () => { if (d.active()) return d.stop(); base = t.value.trim(); d.start({ language: 'es' }).catch(e => { if (e.code === 'not_granted') say('Has dicho que no al micrófono: puedes escribirlo.'); else if (e.code !== 'stopped' && e.code !== 'dismissed') say('No puedo escuchar ahora. Escríbelo, por favor.'); }); }; });
use('desktop').then(async d => { if (!d) return; if (d.app && d.app.dock && d.app.dock.setIcon) { d.app.dock.setIcon(icon()).catch(() => 0); return; } if (!d.install) return; const b = $('#b-inst'), offer = s => { b.hidden = !(s === 'available' || (s === 'installed' && d.install.open)); $('span', b).textContent = s === 'installed' ? 'Abrir app' : 'Instalar'; b.onclick = () => d.install[s === 'installed' ? 'open' : 'request']().then(r => { if (r === 'installed' || r === 'unavailable') offer(r); }, () => 0); }; try { offer(await d.install.state()); } catch (e) { /* no se puede instalar aquí */ } });
}
function icon() { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), R = (a, b, w, h, r, f) => { x.fillStyle = f; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); }; const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#d3f0ff'); g.addColorStop(1, '#86cfff'); x.fillStyle = g; x.beginPath(); x.roundRect(8, 8, 240, 240, 54); x.fill(); R(44, 188, 168, 26, 13, '#c28d00'); R(58, 156, 140, 26, 13, '#e3a700'); R(76, 124, 104, 26, 13, '#ffc81f'); x.fillStyle = '#0d2536'; x.beginPath(); x.moveTo(98, 44); x.lineTo(158, 44); x.lineTo(158, 74); x.lineTo(128, 112); x.lineTo(98, 74); x.fill(); return c.toDataURL('image/png'); }
})();

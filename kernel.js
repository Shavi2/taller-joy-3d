/* kernel.js — geometría para impresión 3D: mallas cerradas, uniones y agujeros,
   lectura de STL/OBJ/3MF/ZIP y escritura de STL. Sin dependencias.
   Funciona en la página, en un Worker y en Node.
   Una malla es {v: Float64Array xyz…, t: Uint32Array abc…, s?: Uint16Array origen de cada triángulo}. */
(function (root) {
'use strict';

const PI = Math.PI, TAU = PI * 2;

function rng(seed) {
  let s = (Math.imul((seed | 0) + 77, 2654435761) >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* ───────── Constructor de mallas ───────── */
class MB {
  constructor() { this.v = []; this.t = []; }
  p(x, y, z) { this.v.push(x, y, z); return this.v.length / 3 - 1; }
  f(a, b, c) { if (a !== b && b !== c && c !== a) this.t.push(a, b, c); }
  q(a, b, c, d) { this.f(a, b, c); this.f(a, c, d); }
  mesh() { return { v: Float64Array.from(this.v), t: Uint32Array.from(this.t) }; }
}

function bbox(v) {
  let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    if (x < a) a = x; if (x > d) d = x;
    if (y < b) b = y; if (y > e) e = y;
    if (z < c) c = z; if (z > f) f = z;
  }
  return v.length ? [a, b, c, d, e, f] : [0, 0, 0, 0, 0, 0];
}
const sizeOf = b => [b[3] - b[0], b[4] - b[1], b[5] - b[2]];

function volume(m) {
  const v = m.v, t = m.t; let s = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    s += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
  }
  return s / 6;
}
function flip(m) {
  const t = Uint32Array.from(m.t);
  for (let i = 0; i < t.length; i += 3) { const k = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = k; }
  return { v: m.v, t, s: m.s };
}
/* Aplica matriz 3×3 (por filas) y traslación. */
function transform(m, R, c) {
  const v = m.v, w = new Float64Array(v.length);
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    w[i] = R[0] * x + R[1] * y + R[2] * z + c[0];
    w[i + 1] = R[3] * x + R[4] * y + R[5] * z + c[1];
    w[i + 2] = R[6] * x + R[7] * y + R[8] * z + c[2];
  }
  const out = { v: w, t: m.t, s: m.s };
  const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]);
  return det < 0 ? flip(out) : out;
}
/* Deja la malla centrada en el origen y con el tamaño exacto pedido. */
function fit(m, s) {
  const b = bbox(m.v), z = sizeOf(b), v = m.v;
  const k = [0, 1, 2].map(i => z[i] > 1e-9 ? s[i] / z[i] : 1), c = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2);
  for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) v[i + j] = (v[i + j] - c[j]) * k[j];
  return m;
}
function concat(list) {
  let nv = 0, nt = 0, hasS = false;
  for (const m of list) { nv += m.v.length; nt += m.t.length; if (m.s) hasS = true; }
  const v = new Float64Array(nv), t = new Uint32Array(nt), s = hasS ? new Uint16Array(nt / 3) : undefined;
  let a = 0, b = 0;
  for (const m of list) {
    v.set(m.v, a); const o = a / 3;
    for (let i = 0; i < m.t.length; i++) t[b + i] = m.t[i] + o;
    if (s && m.s) s.set(m.s, b / 3);
    a += m.v.length; b += m.t.length;
  }
  return { v, t, s };
}

/* ───────── Triangulación (usa todos los vértices, no deja uniones en T) ───────── */
function triangulate(loops, X, Y) {
  let total = 0; for (const l of loops) total += l.length;
  const cap = total + loops.length * 2 + 4;
  const id = new Int32Array(cap), nx = new Int32Array(cap), pv = new Int32Array(cap);
  let n = 0;
  const ring = l => {
    const s = n;
    for (const i of l) { id[n] = i; pv[n] = n - 1; nx[n] = n + 1; n++; }
    pv[s] = n - 1; nx[n - 1] = s; return s;
  };
  const cr = (a, b, c) => { const A = id[a], B = id[b], C = id[c]; return (X[B] - X[A]) * (Y[C] - Y[A]) - (Y[B] - Y[A]) * (X[C] - X[A]); };
  const inTri = (ax, ay, bx, by, cx, cy, px, py) =>
    (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
  const locally = (a, b) => cr(pv[a], a, nx[a]) > 0 ? cr(a, b, nx[a]) <= 0 && cr(a, pv[a], b) <= 0 : cr(a, b, pv[a]) > 0 || cr(a, nx[a], b) > 0;

  let start = ring(loops[0]), left = loops[0].length;
  if (loops.length > 1) {
    const hs = [];
    for (let h = 1; h < loops.length; h++) {
      const s = ring(loops[h]); let p = s, m = s;
      do { if (X[id[p]] < X[id[m]] || (X[id[p]] === X[id[m]] && Y[id[p]] < Y[id[m]])) m = p; p = nx[p]; } while (p !== s);
      hs.push([m, loops[h].length]);
    }
    hs.sort((a, b) => X[id[a[0]]] - X[id[b[0]]]);
    for (const [hole, len] of hs) {
      const hx = X[id[hole]], hy = Y[id[hole]];
      let p = start, qx = -Infinity, m = -1;
      do {
        const px = X[id[p]], py = Y[id[p]], kx = X[id[nx[p]]], ky = Y[id[nx[p]]];
        if (hy <= py && hy >= ky && ky !== py) {
          const x = px + (hy - py) * (kx - px) / (ky - py);
          if (x <= hx && x > qx) { qx = x; m = px < kx ? p : nx[p]; if (x === hx) break; }
        }
        p = nx[p];
      } while (p !== start);
      if (m < 0) { // no debería ocurrir: engancha con el vértice más cercano
        let best = Infinity; p = start;
        do { const d = (X[id[p]] - hx) ** 2 + (Y[id[p]] - hy) ** 2; if (d < best) { best = d; m = p; } p = nx[p]; } while (p !== start);
      } else if (qx !== hx) {
        const stop = m, mx = X[id[m]], my = Y[id[m]]; let tanMin = Infinity; p = m;
        do {
          const px = X[id[p]], py = Y[id[p]];
          if (hx >= px && px >= mx && hx !== px && inTri(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, px, py)) {
            const tan = Math.abs(hy - py) / (hx - px);
            if (locally(p, hole) && (tan < tanMin || (tan === tanMin && px > X[id[m]]))) { m = p; tanMin = tan; }
          }
          p = nx[p];
        } while (p !== stop);
      }
      const a = m, b = hole, a2 = n++, b2 = n++; id[a2] = id[a]; id[b2] = id[b];
      const an = nx[a], bp = pv[b];
      nx[a] = b; pv[b] = a; nx[a2] = an; pv[an] = a2; nx[b2] = a2; pv[a2] = b2; nx[bp] = b2; pv[b2] = bp;
      left += len + 2;
    }
  }
  // recorte de orejas
  const out = [];
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity, p0 = start;
  do { const x = X[id[p0]], y = Y[id[p0]]; if (x < mnx) mnx = x; if (x > mxx) mxx = x; if (y < mny) mny = y; if (y > mxy) mxy = y; p0 = nx[p0]; } while (p0 !== start);
  const span = Math.max(mxx - mnx, mxy - mny, 1e-12);
  const isEar = (b, tol) => {
    const a = pv[b], c = nx[b];
    if (cr(a, b, c) <= span * span * 1e-15) return false;
    const ax = X[id[a]], ay = Y[id[a]], bx = X[id[b]], by = Y[id[b]], cx = X[id[c]], cy = Y[id[c]];
    const lim = -tol * Math.hypot(ax - cx, ay - cy) * span;
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    let p = nx[c];
    while (p !== a) {
      const x = X[id[p]], y = Y[id[p]];
      if (x >= x0 - 1e-12 && x <= x1 + 1e-12 && y >= y0 - 1e-12 && y <= y1 + 1e-12 &&
          !((x === ax && y === ay) || (x === bx && y === by) || (x === cx && y === cy)) &&
          (ax - cx) * (y - cy) - (ay - cy) * (x - cx) >= lim &&
          (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0 && (cx - bx) * (y - by) - (cy - by) * (x - bx) >= 0 &&
          cr(pv[p], p, nx[p]) <= span * span * 1e-13) return false;
      p = nx[p];
    }
    return true;
  };
  const cut = b => {
    const a = pv[b], c = nx[b];
    if (id[a] !== id[b] && id[b] !== id[c] && id[a] !== id[c]) out.push(id[a], id[b], id[c]);
    nx[a] = c; pv[c] = a; left--;
  };
  let ear = start, miss = 0, tol = 1e-12;
  while (left > 3) {
    if (isEar(ear, tol)) { const c = nx[ear]; cut(ear); ear = nx[c]; miss = 0; if (tol === 0) tol = 1e-12; continue; }
    ear = nx[ear];
    if (++miss > left) {
      if (tol > 0) { tol = 0; miss = 0; continue; }
      // sin orejas limpias: quita el vértice más plano
      let p = ear, best = Infinity, bp = ear;
      for (let i = 0; i < left; i++) { const a = Math.abs(cr(pv[p], p, nx[p])); if (a < best) { best = a; bp = p; } p = nx[p]; }
      ear = nx[bp]; cut(bp); miss = 0; tol = 1e-12;
    }
  }
  if (left === 3) cut(ear);
  return out;
}

/* ───────── Contornos 2D ───────── */
const areaOf = l => { let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return s / 2; };
const inside2 = (l, x, y) => {
  let r = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < (l[j][0] - l[i][0]) * (y - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) r = !r;
  return r;
};
/* Agrupa bucles sueltos en polígonos con agujeros. */
function nest(loops) {
  const L = loops.filter(l => l.length > 2).map(l => ({ l, a: Math.abs(areaOf(l)) })).filter(o => o.a > 1e-9).sort((a, b) => b.a - a.a);
  const polys = [];
  L.forEach((o, i) => {
    let depth = 0, parent = null;
    for (let j = i - 1; j >= 0; j--) if (inside2(L[j].l, o.l[0][0], o.l[0][1])) { depth++; if (!parent) parent = L[j]; }
    o.depth = depth;
    if (depth % 2 === 0) { o.poly = { outer: areaOf(o.l) > 0 ? o.l : o.l.slice().reverse(), holes: [] }; polys.push(o.poly); }
    else if (parent && parent.poly) parent.poly.holes.push(areaOf(o.l) < 0 ? o.l : o.l.slice().reverse());
  });
  return polys;
}
function simplify(loop, tol) {
  const n = loop.length; if (n < 5) return loop;
  let k = 0, best = -1;
  for (let i = 1; i < n; i++) { const d = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2; if (d > best) { best = d; k = i; } }
  const keep = new Uint8Array(n + 1); keep[0] = keep[k] = keep[n] = 1;
  const st = [[0, k], [k, n]];
  while (st.length) {
    const [a, b] = st.pop(); if (b - a < 2) continue;
    const A = loop[a], B = loop[b % n], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-12;
    let m = -1, md = tol;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((loop[i][0] - A[0]) * dy - (loop[i][1] - A[1]) * dx) / L; if (d > md) { md = d; m = i; } }
    if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); }
  }
  const r = []; for (let i = 0; i < n; i++) if (keep[i]) r.push(loop[i]);
  return r.length > 2 ? r : loop;
}
/* Curva cerrada suave que pasa por los puntos. */
function smooth(pts, k) {
  const n = pts.length, r = []; k = k || 6;
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      r.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  return r;
}
/* Convierte una rejilla de valores en contornos (marching squares). y hacia arriba. */
function trace(a, w, h, th, tol) {
  const at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1e9 : a[y * w + x] - th;
  const W = w + 1, nxt = new Map(), pos = new Map();
  const key = (x, y, k) => ((y + 1) * (W + 1) + x + 1) * 2 + k; // k=0 arista horizontal, 1 vertical
  const lerp = (a, b) => { if (a < -1e8) a = -Math.abs(b) - 1e-6; if (b < -1e8) b = -Math.abs(a) - 1e-6; return a / (a - b); };
  const add = (k1, p1, k2, p2) => { nxt.set(k1, k2); pos.set(k1, p1); pos.set(k2, p2); };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const A = at(x, y), B = at(x + 1, y), C = at(x + 1, y + 1), D = at(x, y + 1);
    const c = (A > 0 ? 1 : 0) | (B > 0 ? 2 : 0) | (C > 0 ? 4 : 0) | (D > 0 ? 8 : 0);
    if (c === 0 || c === 15) continue;
    const T = () => [key(x, y, 0), [x + lerp(A, B), y]], R = () => [key(x + 1, y, 1), [x + 1, y + lerp(B, C)]];
    const O = () => [key(x, y + 1, 0), [x + lerp(D, C), y + 1]], L = () => [key(x, y, 1), [x, y + lerp(A, D)]];
    const s = (p, q) => add(p[0], p[1], q[0], q[1]);
    switch (c) { // interior a la izquierda una vez invertida la y
      case 1: s(T(), L()); break; case 2: s(R(), T()); break; case 4: s(O(), R()); break; case 8: s(L(), O()); break;
      case 3: s(R(), L()); break; case 6: s(O(), T()); break; case 12: s(L(), R()); break; case 9: s(T(), O()); break;
      case 14: s(L(), T()); break; case 13: s(T(), R()); break; case 11: s(R(), O()); break; case 7: s(O(), L()); break;
      case 5: if (A + B + C + D > 0 && A > -1e8) { s(T(), R()); s(O(), L()); } else { s(T(), L()); s(O(), R()); } break;
      case 10: if (A + B + C + D > 0 && B > -1e8) { s(L(), T()); s(R(), O()); } else { s(R(), T()); s(L(), O()); } break;
    }
  }
  const seen = new Set(), loops = [];
  for (const k0 of nxt.keys()) {
    if (seen.has(k0)) continue;
    const l = []; let k = k0, guard = 0;
    while (k !== undefined && !seen.has(k) && guard++ < 5e6) { seen.add(k); const p = pos.get(k); l.push([p[0], h - p[1]]); k = nxt.get(k); }
    if (l.length > 2) loops.push(tol ? simplify(l, tol) : l);
  }
  return loops;
}
/* Distancia con signo (en píxeles) al borde de una máscara; positiva dentro. */
function sdf(a, w, h, th) {
  const INF = 1e12, n = w * h, inn = new Float64Array(n), outt = new Float64Array(n);
  for (let i = 0; i < n; i++) { const v = a[i] > th; inn[i] = v ? INF : 0; outt[i] = v ? 0 : INF; }
  const pass = g => {
    const M = Math.max(w, h), f = new Float64Array(M), d = new Float64Array(M), v = new Int32Array(M), z = new Float64Array(M + 1);
    const one = m => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < m; q++) {
        let s;
        do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; one(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; one(w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
  };
  pass(inn); pass(outt);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) r[i] = inn[i] > 0 ? Math.sqrt(inn[i]) - 0.5 : 0.5 - Math.sqrt(outt[i]);
  return r;
}
function crosses(loops) {
  const E = []; for (const l of loops) for (let i = 0; i < l.length; i++) E.push([l[i], l[(i + 1) % l.length]]);
  if (E.length > 900) return false;
  const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
    const [a, b] = E[i], [c, d] = E[j]; if (a === c || a === d || b === c || b === d) continue;
    if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) continue;
    if (o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0) return true;
  }
  return false;
}
/* Rellena contornos en una rejilla (por número de vueltas) para volver a trazarlos. */
function raster(loops, n, pad) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const k = Math.max(x1 - x0, y1 - y0) / n || 1, w = Math.ceil((x1 - x0) / k) + 4, h = Math.ceil((y1 - y0) / k) + 4, a = new Float32Array(w * h), S = 3, top = y1 + 2 * k;
  for (let j = 0; j < h * S; j++) {
    const y = top - (j + .5) * k / S, X = [];
    for (const l of loops) for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; if ((p[1] > y) !== (q[1] > y)) X.push([p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), q[1] > p[1] ? 1 : -1]); }
    X.sort((p, q) => p[0] - q[0]); let c = 0;
    for (let i = 0; i + 1 < X.length; i++) { c += X[i][1]; if (!c) continue; const s = Math.ceil((X[i][0] - x0 + 2 * k) / k * S - .5), e = (X[i + 1][0] - x0 + 2 * k) / k * S - .5; for (let u = Math.max(0, s); u <= e && u < w * S; u++) a[(j / S | 0) * w + (u / S | 0)] += 1 / (S * S); }
  }
  const back = L => L.map(l => l.map(([x, y]) => [x0 + (x + .5 - 2) * k, top - (h - y + .5) * k]));
  return { a, w, h, k, back };
}
const flat = polys => [].concat(...polys.map(p => [p.outer, ...p.holes]));
function cleanPolys(loops) {
  if (!crosses(loops)) return nest(loops);
  const r = raster(loops, 360, 0); return nest(r.back(trace(r.a, r.w, r.h, .5, .3)));
}
/* Ensancha (d>0) o estrecha (d<0) contornos, en sus mismas unidades. */
function offset(polys, d, n) {
  const r = raster(flat(polys), n || 420, Math.max(0, d) + Math.abs(d) * .1), D = sdf(r.a, r.w, r.h, .5);
  return nest(r.back(trace(D, r.w, r.h, -d / r.k, .28)));
}
/* Redondea esquinas hacia fuera y hacia dentro con radio r. */
function rounded(polys, r, n) { if (!(r > 0)) return polys; const a = offset(polys, -r, n); if (!a.length) return polys; const b = offset(a, 2 * r, n), c = offset(b, -r, n); return c.length ? c : polys; }
/* Contorno de una función implícita f(x,y) > 0 en [-1,1]². */
function implicit(f, n) {
  const a = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = f((x + .5) / n * 2 - 1, 1 - (y + .5) / n * 2) * 1000;
  return nest(trace(a, n, n, 0, 0.12));
}

const ngon = (n, a0, k) => Array.from({ length: n }, (_, i) => { const a = a0 + TAU * i / n; return [Math.cos(a) * (k || 1), Math.sin(a) * (k || 1)]; });
const FLAT = {
  prism: o => [{ outer: ngon(cl(o.n | 0 || 6, 3, 24), (o.n | 0 || 6) % 2 ? PI / 2 : PI / (o.n | 0 || 6)), holes: [] }],
  star: o => {
    const n = cl(o.n | 0 || 5, 3, 24), k = cl(o.k || .45, .1, .97), p = [];
    for (let i = 0; i < n * 2; i++) { const a = PI / 2 + PI * i / n, r = i % 2 ? k : 1; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return [{ outer: p, holes: [] }];
  },
  heart: () => [{ outer: Array.from({ length: 72 }, (_, i) => { const t = -TAU * i / 72; return [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]; }), holes: [] }],
  moon: o => {
    const k = cl(o.k || .55, .15, .9), p = [], n = 48, c = 1 - k * .9 + .1;
    // círculo grande menos círculo desplazado
    const d = c, r = .92, x = (1 - r * r + d * d) / (2 * d), a = Math.acos(cl(x, -1, 1)), y = Math.sin(a), b = Math.atan2(y, x - d);
    for (let i = 0; i <= n; i++) { const t = a + (TAU - 2 * a) * i / n; p.push([Math.cos(t), Math.sin(t)]); }
    for (let i = 1; i < n; i++) { const t = -b - (TAU - 2 * b) * i / n + TAU; p.push([d + r * Math.cos(t), r * Math.sin(t)]); }
    return [{ outer: areaOf(p) > 0 ? p : p.reverse(), holes: [] }];
  },
  drop: () => { const p = []; for (let i = 0; i < 64; i++) { const t = TAU * i / 64; p.push([Math.sin(t) * Math.sin(t / 2) ** 1.6 * -1, Math.cos(t)]); } return [{ outer: areaOf(p) > 0 ? p : p.reverse(), holes: [] }]; },
  cloud: () => implicit((x, y) => Math.max(.42 - Math.hypot(x + .5, y + .22), .56 - Math.hypot(x + .05, y - .1), .44 - Math.hypot(x - .5, y + .14), Math.min(.3 - Math.abs(y + .34), .52 - Math.abs(x))), 120),
  cross: o => { const k = cl(o.k || .34, .08, .9); return [{ outer: [[-k, -1], [k, -1], [k, -k], [1, -k], [1, k], [k, k], [k, 1], [-k, 1], [-k, k], [-1, k], [-1, -k], [-k, -k]], holes: [] }]; },
  arrow: () => [{ outer: [[-1, -.4], [.1, -.4], [.1, -1], [1, 0], [.1, 1], [.1, .4], [-1, .4]], holes: [] }],
  bolt: () => [{ outer: [[-.15, -1], [.75, .25], [.12, .25], [.42, 1], [-.45, 1], [-.75, -.1], [-.12, -.1]], holes: [] }],
  gear: (o, s) => {
    const n = cl(o.n | 0 || 16, 6, 60), k = 1 - cl(o.k || 2.4 / n * 1.6, .04, .4), p = [];
    for (let i = 0; i < n; i++) for (const [f, r] of [[-.27, k], [-.13, 1], [.13, 1], [.27, k]]) { const a = TAU * (i + f) / n; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const hr = (o.hole || 0) / Math.min(s[0], s[1]), holes = [];
    if (hr > .01 && hr < k * .92) holes.push(ngon(48, 0, hr).reverse());
    return [{ outer: p, holes }];
  },
  tube: (o, s) => {
    const n = o.n ? cl(o.n | 0, 3, 24) : segs(Math.max(s[0], s[1]) / 2), k = o.n ? 1 / Math.cos(PI / n) : 1;
    const a0 = o.n ? (n % 2 ? PI / 2 : PI / n) : 0, u = ngon(n, a0), g = Math.min(Math.max(o.g || 2, .4), Math.max(.1, Math.min(s[0], s[1]) / 2 - .2) / k);
    return { raw: [{ outer: u.map(p => [p[0] * s[0] / 2, p[1] * s[1] / 2]), holes: [u.map(p => [p[0] * (s[0] / 2 - g * k), p[1] * (s[1] / 2 - g * k)]).reverse()] }] };
  },
};
function cl(x, a, b) { return x < a ? a : x > b ? b : x; }
/* Lados de un círculo para que el error sea invisible con boquilla de 0,4 mm. */
function segs(r) { return cl(Math.ceil(PI / Math.acos(1 - .012 / Math.max(r, .5)) / 4) * 4, 24, 128); }

/* ───────── Sólidos ───────── */
function extrude(polys, h, o) {
  o = o || {};
  const b = new MB(), tw = (o.twist || 0) * PI / 180, top = o.top === undefined ? 1 : Math.max(0, o.top);
  const K = o.steps || Math.max(1, Math.ceil(Math.abs(o.twist || 0) / 5), o.bulge ? 24 : 1);
  for (const pl of polys) {
    const loops = [pl.outer, ...pl.holes], X = [], Y = [], ix = [];
    for (const l of loops) ix.push(l.map(p => { X.push(p[0]); Y.push(p[1]); return X.length - 1; }));
    const tri = triangulate(ix, X, Y), n = X.length, L = [];
    for (let k = 0; k <= K; k++) {
      const f = k / K, s = (1 + (top - 1) * f) * (o.bulge ? 1 + o.bulge * Math.sin(PI * f) : 1), a = tw * f, C = Math.cos(a) * s, S = Math.sin(a) * s, z = -h / 2 + h * f, row = [];
      if (s < 1e-6) { const q = b.p(0, 0, z); for (let i = 0; i < n; i++) row.push(q); }
      else for (let i = 0; i < n; i++) row.push(b.p(X[i] * C - Y[i] * S, X[i] * S + Y[i] * C, z));
      L.push(row);
    }
    for (let k = 0; k < K; k++) for (const l of ix) for (let i = 0; i < l.length; i++) {
      const p = l[i], q = l[(i + 1) % l.length]; b.q(L[k][p], L[k][q], L[k + 1][q], L[k + 1][p]);
    }
    for (let i = 0; i < tri.length; i += 3) { b.f(L[0][tri[i]], L[0][tri[i + 2]], L[0][tri[i + 1]]); b.f(L[K][tri[i]], L[K][tri[i + 1]], L[K][tri[i + 2]]); }
  }
  return b.mesh();
}
function lathe(prof, n, o) {
  o = o || {};
  let P = prof.map(p => [Math.abs(p[0]) < 1e-6 ? 0 : Math.abs(p[0]), p[1]]);
  let closed = !!o.closed;
  if (!closed) { if (P[0][0] > 0) P.unshift([0, P[0][1]]); if (P[P.length - 1][0] > 0) P.push([0, P[P.length - 1][1]]); }
  const b = new MB(), R = [], a0 = o.a0 || 0;
  for (const [r, z] of P) {
    if (r === 0) { const q = b.p(0, 0, z); R.push(new Array(n).fill(q)); continue; }
    const row = [];
    for (let j = 0; j < n; j++) { const a = a0 + TAU * j / n, f = o.mod ? o.mod(a, z, r) : 1; row.push(b.p(r * f * Math.cos(a), r * f * Math.sin(a), z)); }
    R.push(row);
  }
  const L = closed ? P.length : P.length - 1;
  for (let i = 0; i < L; i++) { const A = R[i], B = R[(i + 1) % P.length]; for (let j = 0; j < n; j++) { const k = (j + 1) % n; b.q(A[j], A[k], B[k], B[j]); } }
  const m = b.mesh();
  return volume(m) < 0 ? flip(m) : m;
}
function boxMesh(w, d, h, r, all) {
  const X = w / 2, Y = d / 2, Z = h / 2, b = new MB();
  r = Math.min(r || 0, X - .01, Y - .01, all ? Z - .01 : Infinity);
  if (r < .05) {
    const c = []; for (const z of [-Z, Z]) for (const [x, y] of [[-X, -Y], [X, -Y], [X, Y], [-X, Y]]) c.push(b.p(x, y, z));
    b.q(c[3], c[2], c[1], c[0]); b.q(c[4], c[5], c[6], c[7]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.q(c[i], c[j], c[j + 4], c[i + 4]); }
    return b.mesh();
  }
  const m = Math.max(3, segs(r) / 4 >> (all ? 1 : 0)), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], rings = [];
  const layer = (ins, z) => {
    const row = [];
    C.forEach(([sx, sy], q) => {
      if (r - ins < 1e-9) { const k = b.p(sx * (X - r), sy * (Y - r), z); for (let i = 0; i <= m; i++) row.push(k); }
      else for (let i = 0; i <= m; i++) { const a = PI / 2 * (q + i / m); row.push(b.p(sx * (X - r) + (r - ins) * Math.cos(a), sy * (Y - r) + (r - ins) * Math.sin(a), z)); }
    });
    rings.push(row);
  };
  if (all) { for (let i = 0; i <= m; i++) { const a = PI / 2 * i / m; layer(r * (1 - Math.sin(a)), -Z + r * (1 - Math.cos(a))); } for (let i = m; i >= 0; i--) { const a = PI / 2 * i / m; layer(r * (1 - Math.sin(a)), Z - r * (1 - Math.cos(a))); } }
  else { layer(0, -Z); layer(0, Z); }
  const N = rings[0].length;
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.q(rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]); }
  const cap = (row, up) => {
    const u = row.filter((k, i) => k !== row[(i + N - 1) % N]), X2 = u.map(k => b.v[k * 3]), Y2 = u.map(k => b.v[k * 3 + 1]);
    const t = triangulate([u.map((_, i) => i)], X2, Y2);
    for (let i = 0; i < t.length; i += 3) up ? b.f(u[t[i]], u[t[i + 1]], u[t[i + 2]]) : b.f(u[t[i]], u[t[i + 2]], u[t[i + 1]]);
  };
  cap(rings[0], false); cap(rings[rings.length - 1], true);
  return b.mesh();
}
function sweep(path, r, n) { // tubo a lo largo de una línea abierta
  const b = new MB(), R = [], P = path.length;
  const sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], nrm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  const crs = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  let u = null;
  for (let i = 0; i < P; i++) {
    const T = nrm(sub(path[Math.min(P - 1, i + 1)], path[Math.max(0, i - 1)]));
    if (!u) u = nrm(crs(Math.abs(T[2]) < .9 ? [0, 0, 1] : [1, 0, 0], T));
    const w = nrm(crs(T, u)); u = nrm(crs(w, T));
    const row = []; for (let j = 0; j < n; j++) { const a = TAU * j / n, c = Math.cos(a) * r, s = Math.sin(a) * r; row.push(b.p(path[i][0] + u[0] * c + w[0] * s, path[i][1] + u[1] * c + w[1] * s, path[i][2] + u[2] * c + w[2] * s)); }
    R.push(row);
  }
  for (let i = 0; i + 1 < P; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; b.q(R[i][j], R[i][k], R[i + 1][k], R[i + 1][j]); }
  const s = b.p(...path[0]), e = b.p(...path[P - 1]);
  for (let j = 0; j < n; j++) { const k = (j + 1) % n; b.f(s, R[0][k], R[0][j]); b.f(e, R[P - 1][j], R[P - 1][k]); }
  const m = b.mesh(); return volume(m) < 0 ? flip(m) : m;
}
const norm2 = (polys, w, d) => {
  let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
  for (const p of polys) for (const [x, y] of p.outer) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; }
  const kx = w / (c - a || 1), ky = d / (e - b || 1), f = ([x, y]) => [(x - (a + c) / 2) * kx, (y - (b + e) / 2) * ky];
  return polys.map(p => ({ outer: p.outer.map(f), holes: p.holes.map(h => h.map(f)) }));
};
const upright = m => { const v = m.v; for (let i = 0; i < v.length; i += 3) { const y = v[i + 1]; v[i + 1] = -v[i + 2]; v[i + 2] = y; } return m; }; // perfil XY → de pie en XZ
const cleanPts = p => { const r = []; for (const q of p) { const a = [+q[0], +q[1]]; if (!isFinite(a[0]) || !isFinite(a[1])) continue; const l = r[r.length - 1]; if (!l || Math.hypot(l[0] - a[0], l[1] - a[1]) > 1e-4) r.push(a); } if (r.length > 2 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-4) r.pop(); return r; };

/* ───────── Bloques de construcción ─────────
   Medida estándar: 8 mm por botón, 3,2 mm por placa, botón de 4,8 × 1,8 mm.
   o = {n, m: botones a lo ancho y a lo fondo, h: alto en placas (3 = bloque), liso, c: holgura en mm, kind} */
const BR = { P: 8, H: 3.2, R: 2.4, S: 1.8 };
/* Tipos de bloque. l: ancho, largo y alto [mín, máx, …] en botones y placas · red: es redondo, ancho = largo · llano: sin botones arriba · libre: no va a la rejilla */
const TIPOS = {
  recto: { l: [1, 14, 1, 14, 1, 36] }, redondo: { l: [1, 14, 1, 14, 1, 36] }, cilindro: { l: [1, 14, 1, 14, 1, 36], red: 1 }, cono: { l: [1, 14, 1, 14, 2, 24], red: 1 }, cupula: { l: [1, 14, 1, 14, 1, 24], red: 1, llano: 1 },
  rampa: { l: [1, 14, 2, 14, 1, 36] }, tejado: { l: [1, 14, 2, 10, 2, 24], llano: 1 }, invertida: { l: [1, 14, 2, 5, 3, 24] }, arco: { l: [1, 14, 3, 14, 3, 24] },
  esquina: { l: [2, 14, 2, 14, 1, 24] }, 'ala-izq': { l: [2, 14, 2, 14, 1, 12] }, 'ala-der': { l: [2, 14, 2, 14, 1, 12] }, ventana: { l: [2, 8, 1, 1, 6, 15] }, valla: { l: [1, 14, 1, 1, 3, 12], llano: 1 },
  agujeros: { l: [1, 1, 1, 14, 3, 3] }, flor: { l: [3, 3, 3, 3, 1, 1], llano: 1 }, forma: { l: [1, 14, 1, 14, 1, 6] }, rueda: { l: [2, 8, 2, 8, 1, 6], red: 1, llano: 1, libre: 1 }, eje: { l: [1, 1, 2, 14, 1, 1], llano: 1, libre: 1 },
};
const brickOpts = o => {
  const kind = TIPOS[o.kind] && (o.kind !== 'forma' || (o.f && o.f.length)) ? o.kind : 'recto', T = TIPOS[kind], L = T.l, x2 = !!o.x2 && !T.libre, top = x2 ? 7 : 14, d = (v, k) => Math.round(v) || k;
  let n = cl(d(o.n, 2), L[0], Math.min(L[1], top)), m = cl(d(o.m, 4), L[2], Math.min(L[3], top)), h = cl(d(o.h, 3), L[4], L[5]); if (T.red) m = n;
  if (kind === 'forma') { m = Math.min(o.f.length, top); n = Math.min(Math.max(...o.f.map(r => r.length)), top); }
  if (kind !== 'recto' && kind !== 'forma' && n * m > 100) { m = Math.max(L[2], Math.floor(100 / n)); if (T.red) n = m = 10; }
  if (kind === 'invertida') h = Math.max(h, Math.ceil(((m - 1) * 7.2 + 2.2) / 3.2));
  const r = { n, m, h, c: cl(o.c === undefined ? .1 : +o.c, -.1, .4), liso: !!o.liso || !!T.llano, kind }; if (x2) r.x2 = true; if (kind === 'forma') r.f = o.f; return r;
};
function brickSize(o) {
  o = brickOpts(o); const k = o.x2 ? 2 : 1; if (o.kind === 'rueda') return [o.n * 8, o.n * 8, o.h * 3.2]; if (o.kind === 'eje') return [4.6, o.m * 8, 4.6];
  return [(o.n * 8 - .2) * k, (o.m * 8 - .2) * k, (o.h * 3.2 + (o.kind === 'flor' ? 1.2 : o.liso ? 0 : BR.S)) * k];
}
/* Qué cuadros de la rejilla ocupa y en cuáles tiene botón arriba: sirve para apilar y para comprobar montajes */
const alaX = (q, y) => { const D = q.m * 8 - .2, W = q.n * 8 - .2, a = -D / 2, b = D / 2 - 7.8, t = cl((y - a) / (b - a), 0, 1); return -W / 2 + 7.8 + t * (W - 7.8); }; // borde del corte en el ala derecha
const ocupa = (q, i, j) => {
  const { n, m, kind } = q; if (i < 0 || j < 0 || i >= n || j >= m) return false; if (kind === 'forma') return (q.f[m - 1 - j] || '')[i] === '#'; if (kind === 'esquina') return i === 0 || j === 0;
  if (kind === 'ala-izq') return ocupa({ ...q, kind: 'ala-der' }, n - 1 - i, j); if (kind === 'ala-der') return alaX(q, -m * 4 + 8 * j + 7.6) > -n * 4 + 8 * i + .4;
  if (TIPOS[kind].red) { const f = k => Math.max(0, Math.abs(-n * 4 + 4 + 8 * k) - 4); return Math.hypot(f(i), f(j)) < n * 4 - .5; } return true;
};
const boton = (q, i, j) => {
  const { n, m, kind } = q; if (q.liso || !ocupa(q, i, j)) return false; const x = -n * 4 + 4 + 8 * i, y = -m * 4 + 4 + 8 * j;
  if (kind === 'cilindro') return Math.hypot(x, y) + BR.R <= n * 4 + .1; if (kind === 'cono') return n % 2 || n < 4 ? n % 2 === 1 && x === 0 && y === 0 : Math.abs(x) < 5 && Math.abs(y) < 5; if (kind === 'rampa') return j === m - 1;
  if (kind === 'ala-izq') return boton({ ...q, kind: 'ala-der' }, n - 1 - i, j); if (kind === 'ala-der') { const W = n * 8 - .2, D = m * 8 - .2, dx = W - 7.8, dy = D - 7.8; return (alaX(q, y) - x) * dy / Math.hypot(dx, dy) > BR.R + .3 || y > D / 2 - 7.8; } return true;
};
const lista = f => o => { const q = brickOpts(o), k = q.x2 ? 2 : 1, L = []; for (let i = 0; i < q.n; i++) for (let j = 0; j < q.m; j++) if (f(q, i, j)) L.push([(-q.n * 4 + 4 + 8 * i) * k, (-q.m * 4 + 4 + 8 * j) * k]); return L; };
const brickCells = lista(ocupa), brickStuds = lista(boton);
function brick(o) {
  const q = brickOpts(o), { n, m, c } = q, h = q.h * 3.2, W = n * 8 - .2, D = m * 8 - .2, g = 1.5 - c, zc = h - (q.h === 1 ? 1.1 : 1.4), N = 24, e = .25;
  if (q.x2) return transform(brick({ ...q, x2: false, c: c / 2 }), [2, 0, 0, 0, 2, 0, 0, 0, 2], [0, 0, 0]);
  if (q.kind !== 'recto') return brickSpecial(q, h, W, D, g, zc);
  const b = new MB(), M = new Map(), V = (x, y, z) => { const k = Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4); let i = M.get(k); if (i === undefined) M.set(k, i = b.p(x, y, z)); return i; };
  const tri = (a, d, f, up) => up ? b.f(a, d, f) : b.f(a, f, d), quad = (a, d, f, k, up) => { tri(a, d, f, up); tri(a, f, k, up); };
  const cir = (x, y, r, z) => Array.from({ length: N }, (_, k) => V(x + r * Math.cos(TAU * k / N), y + r * Math.sin(TAU * k / N), z));
  const cell = (x0, y0, x1, y1, cx, cy, r, z, up) => { // cuadro con agujero redondo
    const P = cir(cx, cy, r, z), C = [V(x1, y1, z), V(x0, y1, z), V(x0, y0, z), V(x1, y0, z)], Q = N / 4;
    for (let k = 0; k < N; k++) tri(P[k], C[k / Q | 0], P[(k + 1) % N], up); for (let k = 0; k < 4; k++) tri(P[k * Q], C[(k + 3) % 4], C[k], up); return P;
  };
  const band = (A, B, out) => { for (let k = 0; k < A.length; k++) { const j = (k + 1) % A.length; quad(A[k], A[j], B[j], B[k], out); } };
  const line = (k, L) => { const r = [-L / 2]; for (let i = 1; i < k; i++) r.push(-k * 4 + 8 * i); r.push(L / 2); return r; };
  const X = line(n, W), Y = line(m, D);
  // tapa con botones
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    if (q.liso) { quad(V(X[i], Y[j], h), V(X[i + 1], Y[j], h), V(X[i + 1], Y[j + 1], h), V(X[i], Y[j + 1], h), true); continue; }
    const cx = -n * 4 + 4 + 8 * i, cy = -m * 4 + 4 + 8 * j, P0 = cell(X[i], Y[j], X[i + 1], Y[j + 1], cx, cy, BR.R, h, true), P1 = cir(cx, cy, BR.R, h + BR.S - .25), P2 = cir(cx, cy, BR.R - .22, h + BR.S), k0 = V(cx, cy, h + BR.S);
    band(P0, P1, true); band(P1, P2, true); for (let k = 0; k < N; k++) tri(k0, P2[k], P2[(k + 1) % N], true);
  }
  // perímetro en sentido antihorario, con los mismos cortes que la tapa o el techo
  const loop = (xs, ys, z, d) => { const f = (a, i, L) => i === 0 ? a[0] + d : i === L ? a[L] - d : a[i], nx = xs.length - 1, ny = ys.length - 1, r = []; for (let i = 0; i < nx; i++) r.push([f(xs, i, nx), ys[0] + d]); for (let j = 0; j < ny; j++) r.push([xs[nx] - d, f(ys, j, ny)]); for (let i = nx; i > 0; i--) r.push([f(xs, i, nx), ys[ny] - d]); for (let j = ny; j > 0; j--) r.push([xs[0] + d, f(ys, j, ny)]); return { xy: r, id: r.map(p => V(p[0], p[1], z)) }; };
  const A0 = loop(X, Y, 0, e), A1 = loop(X, Y, .3, 0), A2 = loop(X, Y, h, 0); band(A0.id, A1.id, true); band(A1.id, A2.id, true);
  // hueco de abajo
  const iw = W / 2 - g, id = D / 2 - g, cen = (k, L) => { const r = [-L]; if (k > 1) for (let i = 0; i < k; i++) r.push(-k * 4 + 4 + 8 * i); r.push(L); return r; };
  const X2 = n > 1 || m === 1 ? cen(n, iw) : [-iw, iw], Y2 = m > 1 || n === 1 ? cen(m, id) : [-id, id], B0 = loop(X2, Y2, 0, -e), B1 = loop(X2, Y2, .3, 0), B2 = loop(X2, Y2, zc, 0); band(B0.id, B1.id, false); band(B1.id, B2.id, false);
  const all = [...A0.xy, ...B0.xy], ia = A0.xy.map((_, i) => i), ib = B0.xy.map((_, i) => i + A0.xy.length).reverse(), ids = [...A0.id, ...B0.id], T = triangulate([ia, ib], all.map(p => p[0]), all.map(p => p[1])); for (let i = 0; i < T.length; i += 3) b.f(ids[T[i]], ids[T[i + 2]], ids[T[i + 1]]);
  // techo del hueco, con tubos (2 o más de ancho) o pivotes (1 de ancho)
  const ro = 4 * Math.SQRT2 - BR.R - c, ri = Math.min(BR.R, ro - .9), rp = 1.6 - c;
  for (let i = 0; i + 1 < X2.length; i++) for (let j = 0; j + 1 < Y2.length; j++) {
    const x0 = X2[i], x1 = X2[i + 1], y0 = Y2[j], y1 = Y2[j + 1], tube = n > 1 && m > 1 && i > 0 && j > 0 && i < n && j < m, pin = (n === 1 && m > 1 && j > 0 && j < m) || (m === 1 && n > 1 && i > 0 && i < n);
    if (!tube && !pin) { quad(V(x0, y0, zc), V(x1, y0, zc), V(x1, y1, zc), V(x0, y1, zc), false); continue; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = tube ? ro : rp, P = cell(x0, y0, x1, y1, cx, cy, r, zc, false), Q1 = cir(cx, cy, r, .3), Q0 = cir(cx, cy, r - .15, 0); band(Q1, P, true); band(Q0, Q1, true);
    if (pin) { const k0 = V(cx, cy, 0); for (let k = 0; k < N; k++) tri(k0, Q0[k], Q0[(k + 1) % N], false); }
    else { const R0 = cir(cx, cy, ri, 0), R1 = cir(cx, cy, ri, zc), k0 = V(cx, cy, zc); band(R0, Q0, true); band(R0, R1, false); for (let k = 0; k < N; k++) tri(k0, R1[k], R1[(k + 1) % N], false); }
  }
  return b.mesh();
}
/* Contorno de unas celdas de 8 mm, metido d mm hacia dentro: lista de lazos (los huecos salen al revés) */
function maskLoops(on, n, m, d) {
  const E = new Map(), k = (i, j) => i * 64 + j, add = (i, j, x, y) => { const q = k(i, j); if (!E.has(q)) E.set(q, []); E.get(q).push([x, y]); }, out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (on(i, j)) { if (!on(i, j - 1)) add(i, j, i + 1, j); if (!on(i + 1, j)) add(i + 1, j, i + 1, j + 1); if (!on(i, j + 1)) add(i + 1, j + 1, i, j + 1); if (!on(i - 1, j)) add(i, j + 1, i, j); }
  while (E.size) {
    const s0 = E.keys().next().value; let q = s0, P = [], dir = null;
    do { const L = E.get(q), i = q >> 6, j = q & 63; let b = 0; if (L.length > 1 && dir) b = Math.max(0, L.findIndex(p => p[0] - i === -dir[1] && p[1] - j === dir[0])); const [x, y] = L.splice(b, 1)[0]; if (!L.length) E.delete(q); const e = [x - i, y - j]; if (!dir || e[0] !== dir[0] || e[1] !== dir[1]) P.push([i, j, e]); dir = e; q = k(x, y); } while (q !== s0);
    if (P.length > 1 && P[0][2][0] === dir[0] && P[0][2][1] === dir[1]) P.shift();
    out.push(P.map((p, t) => { const a = P[(t + P.length - 1) % P.length][2], b = p[2]; return [(p[0] - n / 2) * 8 + d * (-a[1] - b[1]), (p[1] - m / 2) * 8 + d * (a[0] + b[0])]; }));
  }
  return out;
}
/* Si alguna unión no sale por casualidades de la geometría, se repite girando un poco tubos y muescas */
function brickSpecial(q, h, W, D, g, zc) { let r; for (let i = 0; i < 4; i++) { const a = rotos; r = brickTry(q, h, W, D, g, zc, i * .037); if (rotos === a) return r; } r.dirty = true; return r; }
function brickTry(q, h, W, D, g, zc, a0) {
  const { n, m, c, kind } = q, I = [1, 0, 0, 0, 1, 0, 0, 0, 1], RX = [0, 0, 1, 0, 1, 0, -1, 0, 0], part = (mesh, x, y, z, hole) => ({ mesh, R: I, c: [x, y, z], hole }), px = i => -n * 4 + 4 + 8 * i, py = j => -m * 4 + 4 + 8 * j, ng = cl(Math.round(n * 12), 24, 96), rb = BR.R + c, bajo = Math.min(zc, 2.1);
  const cyl = (r, a, b, k) => lathe([[0, a], [r, a], [r, b], [0, b]], k || 24, { a0 }), stud = (x, y) => part(lathe([[0, h - .5], [BR.R, h - .5], [BR.R, h + BR.S - .25], [BR.R - .22, h + BR.S], [0, h + BR.S]], 24), x, y, 0), S = [], ro = 4 * Math.SQRT2 - BR.R - c, ri = Math.min(BR.R, ro - .9);
  const prismX = (pts, w) => { const r = upright(extrude([{ outer: pts, holes: [] }], w)), v = r.v; for (let i = 0; i < v.length; i += 3) { const x = v[i]; v[i] = -v[i + 1]; v[i + 1] = x; } return r; };
  const tubo = (x, y) => part(extrude([{ outer: ngon(24, a0, ro), holes: [ngon(24, a0, ri).reverse()] }], h * 2), x, y, h), pivote = (x, y) => part(cyl(1.6 - c, -1, h), x, y, 0);
  /* agarre por dentro: tubos donde se juntan cuatro celdas y pivotes entre dos seguidas */
  const tubes = on => { const L = [], T = (i, j) => on(i, j) && on(i - 1, j) && on(i, j - 1) && on(i - 1, j - 1); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { if (T(i, j)) L.push(tubo(px(i) - 4, py(j) - 4)); if (on(i, j) && on(i - 1, j) && !T(i, j) && !T(i, j + 1)) L.push(pivote(px(i) - 4, py(j))); if (on(i, j) && on(i, j - 1) && !T(i, j) && !T(i + 1, j)) L.push(pivote(px(i), py(j) - 4)); } return L; };
  const lleno = (i, j) => i >= 0 && j >= 0 && i < n && j < m, cavity = (mesh, z, on) => part(bake([part(mesh, 0, 0, z), ...tubes(on || lleno).map(t => ({ ...t, hole: true }))]), 0, 0, 0, true);
  const botones = () => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (boton(q, i, j)) S.push(stud(px(i), py(j))); };
  /* huecos para los botones de abajo que tropezarían con una pared que no es recta */
  const muescas = f => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (f(px(i), py(j))) S.push(part(cyl(rb - .04, -1, 2.1), px(i), py(j), 0, true)); };
  const doble = pins => { const base = bake(S); return finish(pins.length ? bake([part(base, 0, 0, 0), ...pins]) : base); };
  if (kind === 'rampa') { // baja hacia el frente; el botón queda en la fila de atrás
    const y0 = -D / 2, y1 = D / 2, yt = y1 - 7.9, lip = q.h > 1 ? 3 : 1.4, sl = (h - lip) / (yt - y0), t = 1.3 * Math.hypot(1, sl), yi = y0 + g, zi = Math.max(2.05, lip - t + sl * g), yk = Math.min(yt + .2, y0 + (zc - lip + t) / sl);
    const O = [[y0, 0], [y1, 0], [y1, h], [yt, h], [y0, lip]], C = [[yi, -1], [y1 - g, -1], [y1 - g, zc], [Math.max(yk, yi + .1), zc], [yi, Math.min(zi, zc - .01)]];
    S.push(part(prismX(O, W), 0, 0, 0), cavity(prismX(C, W - 2 * g), 0)); botones();
  } else if (kind === 'tejado') { // dos aguas, con la cumbre a lo ancho
    const y = D / 2, f = .6, lip = q.h > 2 ? 2.4 : 1.6, sl = (h - lip) / (y - f), t = 1.3 * Math.hypot(1, sl), yi = y - g, zi = Math.max(2.05, lip + sl * g - t), zt = Math.max(zi + .02, h - t), yk = Math.max(.02, Math.min(yi - .02, y - (zt - lip + t) / sl));
    S.push(part(prismX([[-y, 0], [y, 0], [y, lip], [f, h], [-f, h], [-y, lip]], W), 0, 0, 0), cavity(prismX([[-yi, -1], [yi, -1], [yi, zi], [yk, zt], [-yk, zt], [-yi, zi]], W - 2 * g), 0));
  } else if (kind === 'invertida') { // se apoya en la fila de atrás y vuela hacia el frente
    const y0 = -D / 2, y1 = D / 2, yb = y1 - 7.9, pk = 2 * rb, pins = []; S.push(part(prismX([[yb, 0], [y1, 0], [y1, h], [y0, h], [y0, h - 1.6], [yb, .6]], W), 0, 0, 0), part(boxMesh(W - 2 * g, pk, 3.1), 0, py(m - 1), .55, true)); for (let i = 1; i < n; i++) pins.push({ ...part(cyl(1.6 - c, 0, 2.6), px(i) - 4, py(m - 1), 0) }); botones(); return doble(pins);
  } else if (kind === 'arco') { // puente: solo los extremos se apoyan
    S.push(part(boxMesh(W, D, h), 0, 0, h / 2)); const a = (m - 2) * 8 + .2, r = Math.min(a / 2, h - 2.2), P = [[-a / 2, -1], [a / 2, -1]], pins = []; for (let i = 0; i <= 20; i++) P.push([a / 2 * Math.cos(PI * i / 20), Math.max(0, h - 2.2 - r) + r * Math.sin(PI * i / 20)]);
    S.push({ ...part(prismX(P, W + 4), 0, 0, 0, true) }); const pk = 4.8 + 2 * c; for (const j of [0, m - 1]) { S.push(part(boxMesh(W - 2 * g, pk, 7), 0, py(j), -1.1, true)); for (let i = 1; i < n; i++) pins.push(part(cyl(1.6 - c, 0, 2.6), px(i) - 4, py(j), 0)); }
    botones(); return doble(pins);
  } else if (TIPOS[kind].red && kind !== 'rueda') { // cilindro, cono y cúpula
    const R = n * 4 - .1, lip = n > 1 ? 2.4 : Math.min(1.2, h * .4), base = [[0, 0], [R - .25, 0], [R, .3]], zi = kind === 'cilindro' ? zc : n > 1 ? bajo : Math.min(zc, kind === 'cono' ? 3.4 : 2.1), Ri = n > 1 ? R - g : rb - .01; let P;
    if (kind === 'cilindro') P = [...base, [R, h], [0, h]]; else if (kind === 'cono') P = [...base, [R, lip], [n > 3 && n % 2 === 0 ? 7.9 : n > 1 ? 3.9 : 2.75, h], [0, h]]; else { P = [...base, [R, lip]]; for (let i = 1; i <= 12; i++) P.push([i === 12 ? 0 : R * Math.cos(PI * i / 24), lip + (h - lip) * Math.sin(PI * i / 24)]); }
    S.push(part(lathe(P, ng), 0, 0, 0), cavity(cyl(Ri, -1, zi, ng), 0)); if (n > 1) muescas((x, y) => { const d = Math.hypot(x, y); return d + rb > Ri - .02 && d - rb < R; }); if (kind === 'cono' && (n % 2 || n < 4)) S.push(stud(0, 0)); else botones();
  } else if (kind === 'esquina' || kind === 'forma') { // cualquier dibujo hecho con cuadros de 8 mm
    const on = (i, j) => ocupa(q, i, j), pol = d => nest(maskLoops(on, n, m, d)); S.push(part(extrude(pol(.1), h), 0, 0, h / 2), cavity(extrude(pol(.1 + g), zc + 1), (zc - 1) / 2, on)); botones();
  } else if (kind === 'ala-izq' || kind === 'ala-der') { // placa con un lado en diagonal
    const s = kind === 'ala-der' ? 1 : -1, X = W / 2, Y = D / 2, dx = W - 7.8, dy = D - 7.8, L = Math.hypot(dx, dy), nx = dy / L, ny = -dx / L, P = [[-X, -Y], [-X + 7.8, -Y], [X, Y - 7.8], [X, Y], [-X, Y]], A = [-X + 7.8 - nx * g, -Y - ny * g], sl = dy / dx, yA = -Y + g, xA = A[0] + (yA - A[1]) / sl, xB = X - g, yB = A[1] + (xB - A[0]) * sl, Q = [[-X + g, yA], [xA, yA], [xB, yB], [xB, Y - g], [-X + g, Y - g]];
    const poly = p => [{ outer: s > 0 ? p : p.map(a => [-a[0], a[1]]).reverse(), holes: [] }], lejos = (x, y) => ((x * s + X - 7.8) * nx + (y + Y) * ny); // distancia a la diagonal, positiva fuera
    S.push(part(extrude(poly(P), h), 0, 0, h / 2), cavity(extrude(poly(Q), zc + 1), (zc - 1) / 2, (i, j) => boton({ ...q, liso: false }, i, j))); muescas((x, y) => { const d = lejos(x, y); return d + rb > -g - .02 && d - rb < .3; }); botones();
  } else if (kind === 'ventana' || kind === 'valla') {
    const ven = kind === 'ventana', pins = []; S.push(part(boxMesh(W, D, ven ? h : 3.4), 0, 0, ven ? h / 2 : 1.7), part(boxMesh(W - 2 * g, 2 * rb, 3.1), 0, 0, .55, true)); for (let i = 1; i < n; i++) pins.push(part(cyl(1.6 - c, 0, 2.6), px(i) - 4, 0, 0));
    if (ven) { const fr = 2.2, z0 = 3.6, z1 = h - 2.4, k = Math.max(2, Math.round(n / 2)), b = 1.8, w = (W - 2 * fr - (k - 1) * b) / k; for (let i = 0; i < k; i++) S.push(part(boxMesh(w, D + 4, z1 - z0), -W / 2 + fr + w / 2 + i * (w + b), 0, (z0 + z1) / 2, true)); for (let i = 1, f = z1 - z0 > 16 ? 2 : 1; i <= f; i++) pins.push(part(boxMesh(W - 2, 2.2, 1.8), 0, 0, z0 + (z1 - z0) * i / (f + 1))); botones(); }
    else { const k = n * 2, w = 3; for (let i = 0; i < k; i++) { const x = -W / 2 + 2 + i * (W - 4) / (k - 1); pins.push(part(upright(extrude([{ outer: [[-w / 2, 3], [w / 2, 3], [w / 2, h - 1.5], [0, h], [-w / 2, h - 1.5]], holes: [] }], 2.4)), x, 0, 0)); } for (const z of h > 14 ? [.45, .78] : [.62]) pins.push(part(boxMesh(W - 1, 1.4, 1.8), 0, 0, h * z)); }
    return doble(pins);
  } else if (kind === 'agujeros') { // agujeros de lado a lado para pasar un eje
    const pins = []; S.push(part(boxMesh(W, D, h), 0, 0, h / 2), part(boxMesh(2 * rb, D - 2 * g, 3.1), 0, 0, .55, true)); for (let j = 1; j < m; j++) pins.push(part(cyl(1.6 - c, 0, 2.6), 0, py(j) - 4, 0)); for (let j = m > 1 ? 1 : 0; j < m; j++) S.push({ mesh: cyl(2.7, -9, 9, 32), R: RX, c: [0, m > 1 ? py(j) - 4 : 0, 5.8], hole: true }); botones(); return doble(pins);
  } else if (kind === 'flor') { // se sujeta por el botón del centro
    const P = Array.from({ length: 96 }, (_, i) => { const a = TAU * i / 96, r = 11.9 * (.66 + .34 * Math.pow(Math.abs(Math.cos(4 * a)), .6)); return [r * Math.cos(a), r * Math.sin(a)]; }); S.push(part(extrude([{ outer: P, holes: [] }], h), 0, 0, h / 2), part(lathe([[0, h - .5], [3.6, h - .5], [3.6, h + .5], [2.6, h + 1.2], [0, h + 1.2]], 32), 0, 0, 0), part(cyl(rb, -1, 2.1), 0, 0, 0, true)); for (let i = 0; i < 9; i++) if (i !== 4) S.push(part(cyl(rb + .3, -1, 2.1), px(i % 3), py(i / 3 | 0), 0, true));
  } else if (kind === 'rueda') { // tumbada; el eje entra a presión
    const R = n * 4, k = n * 8, dib = r => Array.from({ length: k * 4 }, (_, i) => { const a = TAU * i / (k * 4), f = r - (i % 4 < 2 ? 0 : .7); return [f * Math.cos(a), f * Math.sin(a)]; }), ext = (r, a, b) => part(extrude([{ outer: dib(r), holes: [] }], b - a), 0, 0, (a + b) / 2), af = 2.3 + c * .8 + .05, oc = Array.from({ length: 8 }, (_, i) => [af / Math.cos(PI / 8) * Math.cos(PI / 8 + i * PI / 4), af / Math.cos(PI / 8) * Math.sin(PI / 8 + i * PI / 4)]);
    S.push(ext(R - .7, 0, 1), ext(R, .7, h - .7), ext(R - .7, h - 1, h), part(extrude([{ outer: oc, holes: [] }], h + 4), 0, 0, h / 2, true)); const a = 4.6, b = R - 3.2; if (b - a > 1.5 && h > 5) S.push(part(extrude([{ outer: ngon(48, 0, b), holes: [ngon(48, 0, a).reverse()] }], 3), 0, 0, h, true)); if (b - a > 3) for (let i = 0; i < 5; i++) S.push(part(cyl((b - a) * .36, -2, h + 2), (a + b) / 2 * Math.cos(TAU * i / 5), (a + b) / 2 * Math.sin(TAU * i / 5), 0, true));
  } else if (kind === 'eje') { const a = 2.3, b = 2.3 * Math.tan(PI / 8), L = m * 4, oct = f => [[a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a], [b, -a], [a, -b]].map(p => [p[0] * f, p[1] * f]); const r = upright(extrude([{ outer: oct(1), holes: [] }], 2 * L)); for (let i = 0; i < r.v.length; i += 3) r.v[i + 2] += a; return finish(r);
  } else { // esquinas redondeadas
    const r = n === 1 || m === 1 ? 3.89 : 4.6; S.push(part(boxMesh(W, D, h, r), 0, 0, h / 2)); const ri2 = n === 1 || m === 1 ? 2.4 : 2.4 - c;
    S.push(cavity(boxMesh(W - 2 * g, D - 2 * g, zc + 1, n === 1 && m === 1 ? BR.R + c - .01 : ri2), (zc - 1) / 2)); botones();
  }
  return finish(bake(S));
  function finish(x) { return { v: x.v, t: x.t }; }
}

/* Construye una forma del tamaño s = [ancho, fondo, alto], centrada en el origen. */
function shape(t, s, o) {
  o = o || {}; s = s.map(x => Math.max(.2, Math.abs(+x) || .2));
  const [w, d, h] = s, R = Math.max(w, d) / 2;
  let m;
  const scaleY = q => { for (let i = 0; i < q.v.length; i += 3) q.v[i + 1] *= d / w; return q; };
  switch (t) {
    case 'cyl': {
      const n = o.n ? cl(o.n | 0, 3, 64) : segs(R), b = cl(o.b || 0, 0, Math.min(w / 2, h / 2) - .01), P = [];
      if (b > .05) P.push([0, 0], [w / 2 - b, 0], [w / 2, b], [w / 2, h - b], [w / 2 - b, h], [0, h]); else P.push([0, 0], [w / 2, 0], [w / 2, h], [0, h]);
      m = scaleY(lathe(P, n, { a0: o.n ? (n % 2 ? PI / 2 : PI / n) : 0 })); break;
    }
    case 'cone': m = scaleY(lathe([[0, 0], [w / 2, 0], [w / 2 * cl(o.k || 0, 0, 3), h], [0, h]], segs(R))); break;
    case 'sphere': { const n = segs(R), k = n / 2; m = lathe(Array.from({ length: k + 1 }, (_, i) => [Math.sin(PI * i / k), -Math.cos(PI * i / k)]), n); break; }
    case 'dome': { const n = segs(R), k = n / 4; m = lathe([[0, 0], ...Array.from({ length: k + 1 }, (_, i) => [Math.cos(PI / 2 * i / k), Math.sin(PI / 2 * i / k)])], n); break; }
    case 'egg': { const n = segs(R), k = n / 2; m = lathe(Array.from({ length: k + 1 }, (_, i) => { const a = PI * i / k, z = -Math.cos(a); return [Math.sin(a) * (1 - .18 * z), z]; }), n); break; }
    case 'capsule': { const r = Math.min(w, h) / 2, n = segs(R), k = n / 4, P = []; for (let i = 0; i <= k; i++) { const a = PI / 2 * i / k; P.push([w / 2 * Math.sin(a), r - r * Math.cos(a)]); } for (let i = 0; i <= k; i++) { const a = PI / 2 * i / k; P.push([w / 2 * Math.cos(a), h - r + r * Math.sin(a)]); } m = scaleY(lathe(P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 1e-6), n)); break; }
    case 'torus': { const g = cl(o.g || h, .4, w / 2 - .1), k = Math.max(16, segs(Math.max(g, h) / 2) & ~3), P = Array.from({ length: k }, (_, i) => { const a = TAU * i / k; return [w / 2 - g / 2 + g / 2 * Math.cos(a), h / 2 * Math.sin(a)]; }); m = scaleY(lathe(P, segs(R), { closed: true })); break; }
    case 'pyr': { const n = cl(o.n | 0 || 4, 3, 24); m = extrude([{ outer: ngon(n, n === 4 ? PI / 4 : n % 2 ? PI / 2 : PI / n), holes: [] }], h, { top: cl(o.k || 0, 0, 3) }); break; }
    case 'wedge': m = upright(extrude([{ outer: [[-1, 0], [1, 0], [1, 1]], holes: [] }], 1)); { const v = m.v; for (let i = 0; i < v.length; i += 3) { const x = v[i]; v[i] = -v[i + 1]; v[i + 1] = x; } } break;
    case 'roof': m = upright(extrude([{ outer: [[-1, 0], [1, 0], [0, 1]], holes: [] }], 1)); break;
    case 'half': { const n = segs(Math.max(w, h * 2) / 2) / 2; m = upright(extrude([{ outer: Array.from({ length: n + 1 }, (_, i) => [Math.cos(PI * i / n), Math.sin(PI * i / n)]), holes: [] }], 1)); break; }
    case 'arch': { // puerta: rectángulo con arco arriba, de pie
      const n = 24, r = w / 2, e = Math.min(r, h), b = h - e, P = [[-r, 0], [r, 0]];
      if (b > .01) P.push([r, b]); for (let i = 1; i < n; i++) P.push([r * Math.cos(PI * i / n), b + e * Math.sin(PI * i / n)]); if (b > .01) P.push([-r, b]);
      m = upright(extrude([{ outer: P, holes: [] }], d)); break;
    }
    case 'spring': {
      const g = Math.min(Math.max(o.g || 3, .8), Math.min(w, d, h) / 2.4, Math.min(w, d) ** 2 / Math.max(w, d) * .62), k = cl(o.n || 5, .5, Math.max(.6, (h - g) / (g * 1.2))), n = Math.ceil(k * 32), P = [];
      for (let i = 0; i <= n; i++) { const a = TAU * k * i / n; P.push([Math.cos(a) * (w / 2 - g / 2), Math.sin(a) * (d / 2 - g / 2), (h - g) * i / n]); }
      m = sweep(P, g / 2, 14); break;
    }
    case 'rev': {
      let P = cleanPts(o.pts || [[0, 0], [1, 0], [1, 1], [0, 1]]).map(p => [Math.max(0, p[0]), p[1]]);
      if (o.curve) { // las bases planas se quedan planas; lo demás se suaviza
        let a = 0, b = P.length; const eq = (i, j) => P[i] && P[j] && Math.abs(P[i][1] - P[j][1]) < 1e-6; if (P[0][0] < 1e-6 && eq(0, 1)) a = 1; if (P[b - 1][0] < 1e-6 && eq(b - 1, b - 2)) b--;
        P = [...P.slice(0, a), ...openSmooth(P.slice(a, b), 5).map(p => [Math.max(0, p[0]), p[1]]), ...P.slice(b)]; }
      const Z0 = Math.min(...P.map(p => p[1])), Z1 = Math.max(...P.map(p => p[1])), closed = P.length > 2 && P[0][0] > 1e-3 && P[P.length - 1][0] > 1e-3 && o.closed;
      m = lathe(P, o.n ? cl(o.n | 0, 3, 128) : segs(R), { closed, mod: o.lob ? (a, z) => { const zz = (z - Z0) / (Z1 - Z0 || 1); return 1 + o.lob[1] * (o.lob[3] ? Math.pow(1 - zz, o.lob[3]) : 1) * Math.cos(o.lob[0] * (a + (o.lob[2] || 0) * PI / 180 * zz)); } : null }); break;
    }
    case 'vase': { // hueco: n lóbulos o lados, giro, boca, panza, pared y suelo
      const g = cl(o.g || 1.6, .8, R - 1), fl = cl(o.floor === undefined ? 2 : o.floor, 0, h - 1), n = o.n | 0, pol = o.form === 'lados' && n > 2, N = n ? Math.max(1, Math.round(96 / n)) * n : segs(R), Kz = Math.max(8, Math.ceil(h / 2.5), Math.ceil(Math.abs(o.twist || 0) / 4)), tw = (o.twist || 0) * PI / 180;
      const top = o.top === undefined ? 1.2 : cl(o.top, .2, 4), bu = o.bulge || 0, am = cl(o.a === undefined ? .08 : o.a, 0, .5), pr = f => 1 + (top - 1) * f + bu * Math.sin(PI * f) + (o.waist || 0) * Math.sin(TAU * f);
      const au = a => pol ? Math.cos(PI / n) / Math.cos(((a % (TAU / n)) + TAU / n) % (TAU / n) - PI / n) : 1 + am * Math.cos(n * a); let mx = 0; for (let i = 0; i <= 40; i++) mx = Math.max(mx, pr(i / 40)); mx *= pol || !n ? 1 : 1 + am;
      const b = new MB(), out = [], inn = [], ring = (z, gg) => { const f = z / h, row = []; for (let j = 0; j < N; j++) { const a = TAU * j / N, r = Math.max(.3, w / 2 * pr(f) * au(a) / mx - gg), t = a + tw * f; row.push(b.p(r * Math.cos(t), r * Math.sin(t) * d / w, z)); } return row; };
      const G = pol ? g / Math.cos(PI / n) : g; for (let i = 0; i <= Kz; i++) out.push(ring(h * i / Kz, 0)); for (let i = 0; i <= Kz; i++) inn.push(ring(fl + (h - fl) * i / Kz, G));
      for (let i = 0; i < Kz; i++) for (let j = 0; j < N; j++) { const k = (j + 1) % N; b.q(out[i][j], out[i][k], out[i + 1][k], out[i + 1][j]); b.q(inn[i][k], inn[i][j], inn[i + 1][j], inn[i + 1][k]); }
      for (let j = 0; j < N; j++) { const k = (j + 1) % N; b.q(out[Kz][j], out[Kz][k], inn[Kz][k], inn[Kz][j]); if (!fl) b.q(out[0][k], out[0][j], inn[0][j], inn[0][k]); }
      if (fl) { const c0 = b.p(0, 0, 0), c1 = b.p(0, 0, fl); for (let j = 0; j < N; j++) { const k = (j + 1) % N; b.f(c0, out[0][k], out[0][j]); b.f(c1, inn[0][j], inn[0][k]); } }
      m = b.mesh(); break;
    }
    case 'rrim': { // marco rectangular de esquinas redondas
      const g = cl(o.g || 2, .4, Math.min(w, d) / 2 - .2), rr = (W, D, r) => { r = Math.min(Math.max(r, .3), W / 2 - .01, D / 2 - .01); const n = segs(r) / 4, p = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => { for (let i = 0; i <= n; i++) { const a = PI / 2 * (q + i / n); p.push([sx * (W / 2 - r) + r * Math.cos(a), sy * (D / 2 - r) + r * Math.sin(a)]); } }); return p; };
      m = extrude([{ outer: rr(w, d, o.rr || 4), holes: [rr(w - 2 * g, d - 2 * g, (o.rr || 4) - g).reverse()] }], h); break;
    }
    case 'rim': { // aro que sigue el borde de otra figura: cortadores y marcos
      const g = cl(o.g || 1.2, .4, Math.min(w, d) / 3), q = o.polys || (FLAT[o.of] ? FLAT[o.of](o, [w - 2 * g, d - 2 * g]) : [{ outer: ngon(72, 0), holes: [] }]), P = norm2(q.raw || q, w - 2 * g, d - 2 * g), O = offset(P, g), L = nest([...flat(O.map(p => ({ outer: p.outer, holes: [] }))), ...P.map(p => p.outer)]);
      m = extrude(L, h); break;
    }
    case 'poly': case 'text': {
      let P = o.polys || cleanPolys((o.loops || [o.pts || [[-1, -1], [1, -1], [1, 1], [-1, 1]]]).map(cleanPts).filter(l => l.length > 2).map(l => o.curve ? smooth(l, 6) : l));
      if (!P.length) P = [{ outer: [[-1, -1], [1, -1], [1, 1], [-1, 1]], holes: [] }];
      P = norm2(P, w, o.up ? h : d); if (o.rnd) P = rounded(P, o.rnd); m = extrude(P, o.up ? d : h, { twist: o.twist, top: o.top, bulge: o.bulge }); if (o.up) m = upright(m); break;
    }
    case 'brick': { const r = brick(o), b = bbox(r.v); for (let i = 0; i < r.v.length; i += 3) for (let j = 0; j < 3; j++) r.v[i + j] -= (b[j] + b[j + 3]) / 2; return r; }
    case 'mesh': m = { v: Float64Array.from(o.mesh.v), t: Uint32Array.from(o.mesh.t) }; break;
    default:
      if (FLAT[t]) { const f = FLAT[t](o, s); m = extrude(f.raw || norm2(f, w, d), h, { twist: o.twist, top: o.top }); }
      else return boxMesh(w, d, h, o.r, o.all);
  }
  return fit(m, s);
}
function openSmooth(p, k) {
  const n = p.length, r = []; if (n < 3) return p;
  for (let i = 0; i + 1 < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n - 1, i + 2)];
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; r.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); }
  }
  r.push(p[n - 1]); return r;
}

/* ───────── Árbol de cajas para cruces y rayos ───────── */
function bvh(m) {
  const { v, t } = m, n = t.length / 3, box = new Float64Array(n * 6), cen = new Float64Array(n * 3), ord = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    ord[i] = i;
    for (let k = 0; k < 3; k++) {
      const a = v[t[i * 3] * 3 + k], b = v[t[i * 3 + 1] * 3 + k], c = v[t[i * 3 + 2] * 3 + k];
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c); box[i * 6 + k] = lo; box[i * 6 + 3 + k] = hi; cen[i * 3 + k] = (lo + hi) / 2;
    }
  }
  const nb = [], nl = [], nc = []; // caja, izquierda/inicio, cuenta (0 = nodo interno)
  const build = (s, e) => {
    const st = [[s, e, -1, 0]];
    while (st.length) {
      const [a, b, par, side] = st.pop(), id = nl.length;
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
      for (let i = a; i < b; i++) {
        const q = ord[i] * 6, c = ord[i] * 3;
        if (box[q] < x0) x0 = box[q]; if (box[q + 1] < y0) y0 = box[q + 1]; if (box[q + 2] < z0) z0 = box[q + 2];
        if (box[q + 3] > x1) x1 = box[q + 3]; if (box[q + 4] > y1) y1 = box[q + 4]; if (box[q + 5] > z1) z1 = box[q + 5];
        if (cen[c] < cx0) cx0 = cen[c]; if (cen[c] > cx1) cx1 = cen[c]; if (cen[c + 1] < cy0) cy0 = cen[c + 1]; if (cen[c + 1] > cy1) cy1 = cen[c + 1]; if (cen[c + 2] < cz0) cz0 = cen[c + 2]; if (cen[c + 2] > cz1) cz1 = cen[c + 2];
      }
      nb.push(x0, y0, z0, x1, y1, z1); nl.push(a); nc.push(b - a);
      if (par >= 0 && side) nl[par] = id; // hijo derecho; el izquierdo es par+1
      if (b - a > 4) {
        const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0, ax = ex > ey && ex > ez ? 0 : ey > ez ? 1 : 2, ext = [ex, ey, ez][ax];
        if (ext > 1e-12) {
          const mid = [cx0, cy0, cz0][ax] + ext / 2; let i = a, j = b - 1;
          while (i <= j) { if (cen[ord[i] * 3 + ax] < mid) i++; else { const q = ord[i]; ord[i] = ord[j]; ord[j] = q; j--; } }
          if (i === a || i === b) i = (a + b) >> 1;
          nc[id] = 0; st.push([i, b, id, 1], [a, i, id, 0]);
        }
      }
    }
  };
  if (n) build(0, n);
  return { box, ord, nb: Float64Array.from(nb), nl: Int32Array.from(nl), nc: Int32Array.from(nc), n };
}
function queryBox(T, x0, y0, z0, x1, y1, z1, cb) {
  if (!T.n) return;
  const st = [0], { nb, nl, nc, ord, box } = T;
  while (st.length) {
    const i = st.pop(), q = i * 6;
    if (nb[q] > x1 || nb[q + 3] < x0 || nb[q + 1] > y1 || nb[q + 4] < y0 || nb[q + 2] > z1 || nb[q + 5] < z0) continue;
    if (nc[i]) { for (let k = nl[i]; k < nl[i] + nc[i]; k++) { const f = ord[k], b = f * 6; if (box[b] <= x1 && box[b + 3] >= x0 && box[b + 1] <= y1 && box[b + 4] >= y0 && box[b + 2] <= z1 && box[b + 5] >= z0) cb(f); } }
    else st.push(i + 1, nl[i]);
  }
}
/* Primer impacto (o todos) de un rayo. cb(tri, dist, signo, margen) */
function rayAll(m, T, o, d, cb) {
  if (!T.n) return;
  const { nb, nl, nc, ord } = T, { v, t } = m, ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2], st = [0];
  while (st.length) {
    const i = st.pop(), q = i * 6;
    let a = (nb[q] - o[0]) * ix, b = (nb[q + 3] - o[0]) * ix, lo = Math.min(a, b), hi = Math.max(a, b);
    a = (nb[q + 1] - o[1]) * iy; b = (nb[q + 4] - o[1]) * iy; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    a = (nb[q + 2] - o[2]) * iz; b = (nb[q + 5] - o[2]) * iz; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    if (hi < Math.max(lo, 0) - 1e-9) continue;
    if (!nc[i]) { st.push(i + 1, nl[i]); continue; }
    for (let k = nl[i]; k < nl[i] + nc[i]; k++) {
      const f = ord[k], A = t[f * 3] * 3, B = t[f * 3 + 1] * 3, C = t[f * 3 + 2] * 3;
      const e1x = v[B] - v[A], e1y = v[B + 1] - v[A + 1], e1z = v[B + 2] - v[A + 2], e2x = v[C] - v[A], e2y = v[C + 1] - v[A + 1], e2z = v[C + 2] - v[A + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-14) continue;
      const inv = 1 / det, sx = o[0] - v[A], sy = o[1] - v[A + 1], sz = o[2] - v[A + 2], u = (sx * px + sy * py + sz * pz) * inv;
      if (u < -1e-9 || u > 1 + 1e-9) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
      if (w < -1e-9 || u + w > 1 + 1e-9) continue;
      const D = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (D > 0) cb(f, D, det > 0 ? 1 : -1, Math.min(u, w, 1 - u - w));
    }
  }
}
function winding(m, T, p) {
  const r = rng(Math.round(p[0] * 977 + p[1] * 131 + p[2] * 17));
  for (let k = 0; k < 8; k++) {
    const a = r() * TAU, z = r() * 1.6 - .8, q = Math.sqrt(1 - z * z), d = [Math.cos(a) * q, Math.sin(a) * q, z];
    let w = 0, bad = false;
    rayAll(m, T, p, d, (f, D, s, e) => { if (e < 1e-7) bad = true; w -= s; });
    if (!bad || k === 7) return w;
  }
}

/* ───────── Unión, resta e intersección ─────────
   Cada malla se mueve menos de una milésima de milímetro para que no haya caras
   exactamente coplanares; los cruces se deciden con el signo de un determinante
   calculado siempre en el mismo orden, así el resultado queda cerrado. */
function prep(m, e, seed) {
  const { v, t } = m, n = v.length / 3, N = new Float64Array(v.length), r = rng(seed), w = new Float64Array(v.length);
  for (let i = 0; i < t.length; i += 3) {
    const I = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3];
    const ux = v[I[1]] - v[I[0]], uy = v[I[1] + 1] - v[I[0] + 1], uz = v[I[1] + 2] - v[I[0] + 2], x = v[I[2]] - v[I[0]], y = v[I[2] + 1] - v[I[0] + 1], z = v[I[2] + 2] - v[I[0] + 2];
    let nx = uy * z - uz * y, ny = uz * x - ux * z, nz = ux * y - uy * x; const L = Math.hypot(nx, ny, nz); if (L < 1e-14) continue;
    nx /= L; ny /= L; nz /= L;
    for (let k = 0; k < 3; k++) { // peso = ángulo en la esquina
      const a = I[k], b = I[(k + 1) % 3], c = I[(k + 2) % 3];
      const px = v[b] - v[a], py = v[b + 1] - v[a + 1], pz = v[b + 2] - v[a + 2], qx = v[c] - v[a], qy = v[c + 1] - v[a + 1], qz = v[c + 2] - v[a + 2];
      const g = Math.acos(cl((px * qx + py * qy + pz * qz) / (Math.hypot(px, py, pz) * Math.hypot(qx, qy, qz) || 1), -1, 1));
      N[a] += nx * g; N[a + 1] += ny * g; N[a + 2] += nz * g;
    }
  }
  const E = e * (1 + .6 * r());
  for (let i = 0; i < n * 3; i += 3) {
    const L = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    for (let k = 0; k < 3; k++) w[i + k] = v[i + k] + N[i + k] / L * E + (r() - .5) * e * .12;
  }
  return { v: w, t: m.t, s: m.s };
}

function boolRaw(A, B, op) { // op: 0 unión, 1 A−B, 2 intersección
  const nA = A.v.length / 3, nB = B.v.length / 3, mA = A.t.length / 3, mB = B.t.length / 3, M = mA + mB;
  const V = new Array((nA + nB) * 3); for (let i = 0; i < A.v.length; i++) V[i] = A.v[i]; for (let i = 0; i < B.v.length; i++) V[nA * 3 + i] = B.v[i];
  const T = new Uint32Array(M * 3); T.set(A.t); for (let i = 0; i < B.t.length; i++) T[mA * 3 + i] = B.t[i] + nA;
  // aristas
  const TE = new Int32Array(M * 3), cap = 1 << Math.ceil(Math.log2(M * 3 * 2 + 16)), hk = new Float64Array(cap).fill(-1), hv = new Int32Array(cap), NV = nA + nB;
  let ne = 0; const eHead = [], eNext = new Int32Array(M * 3).fill(-1);
  for (let i = 0; i < M * 3; i++) {
    const a = T[i], b = T[i % 3 === 2 ? i - 2 : i + 1], k = a < b ? a * NV + b : b * NV + a;
    let h = (Math.imul(a ^ b, 2654435761) ^ Math.imul(a + b, 40503)) >>> 0 & cap - 1;
    while (hk[h] !== -1 && hk[h] !== k) h = h + 1 & cap - 1;
    if (hk[h] === -1) { hk[h] = k; hv[h] = ne++; eHead.push(-1); }
    const e = hv[h]; TE[i] = e; eNext[i] = eHead[e]; eHead[e] = i;
  }
  // signo del tetraedro abcd, siempre evaluado en el mismo orden
  const det = (a, b, c, d) => {
    a *= 3; b *= 3; c *= 3; d *= 3;
    const x = V[a], y = V[a + 1], z = V[a + 2], bx = V[b] - x, by = V[b + 1] - y, bz = V[b + 2] - z, cx = V[c] - x, cy = V[c + 1] - y, cz = V[c + 2] - z, dx = V[d] - x, dy = V[d + 1] - y, dz = V[d + 2] - z;
    return (by * cz - bz * cy) * dx + (bz * cx - bx * cz) * dy + (bx * cy - by * cx) * dz;
  };
  const ori = (a, b, c, d) => {
    let s = 1, k;
    if (a > b) { k = a; a = b; b = k; s = -s; } if (c > d) { k = c; c = d; d = k; s = -s; }
    if (a > c) { k = a; a = c; c = k; s = -s; } if (b > d) { k = b; b = d; d = k; s = -s; } if (b > c) { k = b; b = c; c = k; s = -s; }
    return det(a, b, c, d) >= 0 ? s : -s;
  };
  const crossId = new Map(), ePts = new Map(); let nv = NV;
  const cross = (e, f, p, q) => {
    const key = e * M + f; let id = crossId.get(key); if (id !== undefined) return id;
    if (p > q) { const k = p; p = q; q = k; }
    const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2], dp = det(a, b, c, p), dq = det(a, b, c, q);
    let t = Math.abs(dp) + Math.abs(dq) > 1e-11 ? dp / (dp - dq) : NaN;
    if (!(t > 0 && t < 1)) { // cara casi nula: punto del segmento más cercano al centro de la cara
      const g = [0, 1, 2].map(i => (V[a * 3 + i] + V[b * 3 + i] + V[c * 3 + i]) / 3), u = [0, 1, 2].map(i => V[q * 3 + i] - V[p * 3 + i]);
      t = cl(((g[0] - V[p * 3]) * u[0] + (g[1] - V[p * 3 + 1]) * u[1] + (g[2] - V[p * 3 + 2]) * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1), 1e-9, 1 - 1e-9);
    }
    for (let i = 0; i < 3; i++) V.push(V[p * 3 + i] + (V[q * 3 + i] - V[p * 3 + i]) * t);
    id = nv++; crossId.set(key, id);
    let l = ePts.get(e); if (!l) ePts.set(e, l = []); l.push([t, id]);
    return id;
  };
  const segs = new Map(); // triángulo → [inicio, fin, triángulo contrario, …]
  const addSeg = (t, s, e, o) => { let l = segs.get(t); if (!l) segs.set(t, l = []); l.push(s, e, o); };
  const TB = bvh(B), bb = TB.nb;
  const n1 = [1, 2, 0];
  for (let i = 0; i < mA; i++) {
    const a = [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]];
    const x0 = Math.min(V[a[0] * 3], V[a[1] * 3], V[a[2] * 3]), x1 = Math.max(V[a[0] * 3], V[a[1] * 3], V[a[2] * 3]); if (x0 > bb[3] || x1 < bb[0]) continue;
    const y0 = Math.min(V[a[0] * 3 + 1], V[a[1] * 3 + 1], V[a[2] * 3 + 1]), y1 = Math.max(V[a[0] * 3 + 1], V[a[1] * 3 + 1], V[a[2] * 3 + 1]); if (y0 > bb[4] || y1 < bb[1]) continue;
    const z0 = Math.min(V[a[0] * 3 + 2], V[a[1] * 3 + 2], V[a[2] * 3 + 2]), z1 = Math.max(V[a[0] * 3 + 2], V[a[1] * 3 + 2], V[a[2] * 3 + 2]); if (z0 > bb[5] || z1 < bb[2]) continue;
    queryBox(TB, x0, y0, z0, x1, y1, z1, fb => {
      const j = fb + mA, b = [T[j * 3], T[j * 3 + 1], T[j * 3 + 2]];
      const sa = [ori(b[0], b[1], b[2], a[0]), ori(b[0], b[1], b[2], a[1]), ori(b[0], b[1], b[2], a[2])]; if (sa[0] === sa[1] && sa[1] === sa[2]) return;
      const sb = [ori(a[0], a[1], a[2], b[0]), ori(a[0], a[1], a[2], b[1]), ori(a[0], a[1], a[2], b[2])]; if (sb[0] === sb[1] && sb[1] === sb[2]) return;
      let st = -1, en = -1, cnt = 0;
      for (let k = 0; k < 3; k++) {
        const p = a[k], q = a[n1[k]]; if (sa[k] === sa[n1[k]]) continue;
        const o = ori(p, q, b[0], b[1]); if (o !== ori(p, q, b[1], b[2]) || o !== ori(p, q, b[2], b[0])) continue;
        const id = cross(TE[i * 3 + k], j, p, q); cnt++; if (sa[n1[k]] > 0) st = id; else en = id;
      }
      for (let k = 0; k < 3; k++) {
        const p = b[k], q = b[n1[k]]; if (sb[k] === sb[n1[k]]) continue;
        const o = ori(p, q, a[0], a[1]); if (o !== ori(p, q, a[1], a[2]) || o !== ori(p, q, a[2], a[0])) continue;
        const id = cross(TE[j * 3 + k], i, p, q); cnt++; if (sb[n1[k]] < 0) st = id; else en = id;
      }
      if (!cnt) return;
      if (cnt !== 2 || st < 0 || en < 0) throw new Error('cruce ambiguo');
      addSeg(i, st, en, j); addSeg(j, st, en, i);
    });
  }
  const lab = new Int8Array(M), src = new Uint16Array(M), sOf = t => t < mA ? (A.s ? A.s[t] : 0) : (B.s ? B.s[t - mA] : 0);
  for (let i = 0; i < M; i++) src[i] = sOf(i);
  const out = [], os = [], stack = [];
  const want = t => t < mA ? (op === 2 ? 1 : 2) : (op === 0 ? 2 : 1); // 1 = dentro del otro, 2 = fuera
  const inv = t => op === 1 && t >= mA;
  const emit = (t, a, b, c, s) => { if (inv(t)) out.push(a, c, b); else out.push(a, b, c); os.push(s); };
  for (const t of segs.keys()) lab[t] = 3;
  for (const [t, sg] of segs) splitTri(t, sg);

  function splitTri(t, sg) {
    const c = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], ringV = [], whole = [];
    for (let k = 0; k < 3; k++) {
      ringV.push(c[k]); const e = TE[t * 3 + k], l = ePts.get(e); whole.push(l ? -1 : e);
      if (l) { const q = l.slice().sort((a, b) => a[0] - b[0]); if (c[k] > c[n1[k]]) q.reverse(); for (const x of q) { ringV.push(x[1]); whole.push(-1); } }
    }
    // proyección al plano dominante conservando el sentido
    const g = i => [V[c[1] * 3 + i] - V[c[0] * 3 + i], V[c[2] * 3 + i] - V[c[0] * 3 + i]], [ux, wx] = g(0), [uy, wy] = g(1), [uz, wz] = g(2);
    const N = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], ab = N.map(Math.abs), ax = ab[0] > ab[1] && ab[0] > ab[2] ? 0 : ab[1] > ab[2] ? 1 : 2;
    let i1 = (ax + 1) % 3, i2 = (ax + 2) % 3; if (N[ax] < 0) { const k = i1; i1 = i2; i2 = k; }
    const loc = new Map(), ids = [], X = [], Y = [], L = id => { let k = loc.get(id); if (k === undefined) { k = ids.length; loc.set(id, k); ids.push(id); X.push(V[id * 3 + i1]); Y.push(V[id * 3 + i2]); } return k; };
    const R = ringV.map(L), nr = R.length, H = []; // semiaristas: [desde, hasta, tipo(0 borde,1 directa,2 inversa), extra]
    const outE = []; const addH = (a, b, ty, ex) => { const h = H.length; H.push([a, b, ty, ex, h]); (outE[a] = outE[a] || []).push(h); return h; };
    for (let k = 0; k < nr; k++) addH(R[k], R[(k + 1) % nr], 0, whole[k]);
    for (let k = 0; k < sg.length; k += 3) { const a = L(sg[k]), b = L(sg[k + 1]); addH(a, b, 1, sg[k + 2]); addH(b, a, 2, sg[k + 2]); }
    const twin = h => H[h][2] === 1 ? h + 1 : H[h][2] === 2 ? h - 1 : -1;
    const used = new Uint8Array(H.length), cyc = [];
    for (let h0 = 0; h0 < H.length; h0++) {
      if (used[h0]) continue;
      const pts = [], hs = []; let h = h0, guard = 0;
      do {
        if (used[h] || guard++ > H.length) throw new Error('contorno abierto');
        used[h] = 1; pts.push(H[h][0]); hs.push(h);
        const v = H[h][1], u = H[h][0], tw = twin(h), opts = (outE[v] || []).filter(k => k !== tw);
        if (!opts.length) { if (tw < 0) throw new Error('sin salida'); h = tw; continue; }
        if (opts.length === 1) { h = opts[0]; continue; }
        const sgm = opts.filter(k => H[k][2]);
        if (H[h][2] === 0 && sgm.length === 1) { h = sgm[0]; continue; }
        const a0 = Math.atan2(Y[u] - Y[v], X[u] - X[v]); let bd = Infinity, bh = opts[0];
        for (const k of opts) { const w = H[k][1]; let dl = a0 - Math.atan2(Y[w] - Y[v], X[w] - X[v]); while (dl <= 1e-15) dl += TAU; while (dl > TAU) dl -= TAU; if (dl < bd) { bd = dl; bh = k; } }
        h = bh;
      } while (h !== h0);
      let ar = 0; for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) ar += X[pts[j]] * Y[pts[k]] - X[pts[k]] * Y[pts[j]];
      cyc.push({ pts, hs, ar, edge: hs.some(k => H[k][2] === 0) });
    }
    // bucles interiores: el directo y el inverso comparten vértices y tienen áreas opuestas
    const pair = new Map();
    for (const y of cyc) if (!y.edge) { const k = Math.min(...y.pts) + ':' + y.pts.length, o = pair.get(k); if (o) { const a = Math.abs(o.ar) || 1e-300; if (o.ar >= 0) { o.ar = a; y.ar = -a; } else { o.ar = -a; y.ar = a; } } else pair.set(k, y); }
    const faces = cyc.filter(y => y.edge || y.ar > 0).map(y => ({ o: y, h: [] })), holes = cyc.filter(y => !y.edge && y.ar <= 0);
    for (const y of holes) {
      const p = y.pts[0], q = y.pts[1 % y.pts.length], x = (X[p] + X[q]) / 2, w = (Y[p] + Y[q]) / 2; let best = null;
      for (const f of faces) { if (!f.o.edge && f.o.pts.length === y.pts.length && Math.min(...f.o.pts) === Math.min(...y.pts)) continue; if (inside2(f.o.pts.map(k => [X[k], Y[k]]), x, w) && (!best || Math.abs(f.o.ar) < Math.abs(best.o.ar))) best = f; }
      (best || faces.find(f => f.o.edge) || faces[0]).h.push(y);
    }
    const isA = t < mA;
    for (const f of faces) {
      const all = [f.o, ...f.h]; let dir = 0, opp = -1;
      for (const y of all) for (const k of y.hs) if (H[k][2]) { if (dir && dir !== H[k][2]) throw new Error('lado incoherente'); dir = H[k][2]; if (opp < 0) opp = H[k][3]; }
      if (!dir) throw new Error('cara sin lado');
      const label = isA ? (dir === 1 ? 1 : 2) : (dir === 1 ? 2 : 1), keep = label === want(t), s = op === 1 && !isA ? sOf(opp) : sOf(t);
      for (const k of f.o.hs) if (H[k][2] === 0 && H[k][3] >= 0) for (let i = eHead[H[k][3]]; i >= 0; i = eNext[i]) { const u = (i / 3) | 0; if (u !== t && !lab[u]) { lab[u] = label; if (op === 1 && !isA) src[u] = s; stack.push(u); } }
      if (keep) { const tr = triangulate(all.map(y => y.pts), X, Y); for (let k = 0; k < tr.length; k += 3) emit(t, ids[tr[k]], ids[tr[k + 1]], ids[tr[k + 2]], s); }
    }
  }
  const flood = () => { while (stack.length) { const t = stack.pop(); for (let k = 0; k < 3; k++) for (let i = eHead[TE[t * 3 + k]]; i >= 0; i = eNext[i]) { const u = (i / 3) | 0; if (!lab[u]) { lab[u] = lab[t]; src[u] = op === 1 && t >= mA ? src[t] : src[u]; stack.push(u); } } } };
  flood();
  let TA = null;
  for (let t = 0; t < M; t++) {
    if (lab[t]) continue;
    const p = [0, 1, 2].map(i => (V[T[t * 3] * 3 + i] + V[T[t * 3 + 1] * 3 + i] + V[T[t * 3 + 2] * 3 + i]) / 3);
    let w; if (t < mA) w = winding(B, TB, p); else { TA = TA || bvh(A); w = winding(A, TA, p); }
    lab[t] = w > 0 ? 1 : 2; stack.push(t); flood();
  }
  for (let t = 0; t < M; t++) if (lab[t] !== 3 && lab[t] === want(t)) emit(t, T[t * 3], T[t * 3 + 1], T[t * 3 + 2], src[t]);
  // compactar
  const map = new Int32Array(nv).fill(-1), v2 = []; let k = 0; const t2 = new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) { const a = out[i]; if (map[a] < 0) { map[a] = k++; v2.push(V[a * 3], V[a * 3 + 1], V[a * 3 + 2]); } t2[i] = map[a]; }
  return { v: Float64Array.from(v2), t: t2, s: Uint16Array.from(os) };
}
const apart = (a, b) => a[0] > b[3] || a[3] < b[0] || a[1] > b[4] || a[4] < b[1] || a[2] > b[5] || a[5] < b[2];
let fails = 0, rotos = 0;
function bool(A, B, op, deep) {
  if (!A.t.length) return op === 0 ? B : A;
  if (!B.t.length) return op === 2 ? B : A;
  if (apart(bbox(A.v), bbox(B.v))) return op === 0 ? concat([A, B]) : op === 1 ? A : { v: new Float64Array(0), t: new Uint32Array(0), s: new Uint16Array(0) };
  let b = B;
  for (let i = 0; i < 5; i++) {
    try { return boolRaw(A, b, op); }
    catch (e) { fails++; b = prep(B, 1.1e-4 * (i + 1), 991 + i * 37); }
  }
  if (!deep) { // quizá una de las dos son varias cáscaras encimadas: se resuelven y se reintenta
    const a2 = resolve(A), b2 = resolve(B);
    if (a2 !== A || b2 !== B) return bool(a2, b2, op, true);
  }
  rotos++; if (op === 0) { const r = concat([A, B]); r.dirty = true; return r; }
  return { v: A.v, t: A.t, s: A.s, dirty: true };
}
function shells(m) {
  const n = m.v.length / 3, p = new Int32Array(n), t = m.t; for (let i = 0; i < n; i++) p[i] = i;
  const f = i => { while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; };
  for (let i = 0; i < t.length; i += 3) { const a = f(t[i]), b = f(t[i + 1]); if (a !== b) p[a] = b; const c = f(t[i + 2]), d = f(t[i + 1]); if (c !== d) p[c] = d; }
  const G = new Map(); for (let i = 0; i < t.length; i += 3) { const k = f(t[i]); let g = G.get(k); if (!g) G.set(k, g = []); g.push(i); }
  return [...G.values()].map(g => {
    const map = new Map(), v = [], q = new Uint32Array(g.length * 3), s = new Uint16Array(g.length); let c = 0;
    g.forEach((i, j) => { for (let k = 0; k < 3; k++) { const a = t[i + k]; let b = map.get(a); if (b === undefined) { map.set(a, b = c++); v.push(m.v[a * 3], m.v[a * 3 + 1], m.v[a * 3 + 2]); } q[j * 3 + k] = b; } s[j] = m.s ? m.s[i / 3] : 0; });
    return { v: Float64Array.from(v), t: q, s };
  });
}
function resolve(m) {
  const S = shells(m); if (S.length < 2 || S.length > 400) return m;
  const pos = [], neg = []; for (const s of S) { const v = volume(s); (v >= 0 ? pos : neg).push(v >= 0 ? s : flip(s)); }
  if (!pos.length) return m;
  let r = unionAll(pos.map((s, i) => prep(s, 2e-5, 300 + i))); if (neg.length) r = bool(r, unionAll(neg.map((s, i) => prep(s, 2e-5, 900 + i))), 1, true);
  return r;
}
function unionAll(list) {
  let L = list.slice();
  if (!L.length) return { v: new Float64Array(0), t: new Uint32Array(0), s: new Uint16Array(0) };
  while (L.length > 1) { const n = []; for (let i = 0; i < L.length; i += 2) n.push(i + 1 < L.length ? bool(L[i], L[i + 1], 0) : L[i]); L = n; }
  return L[0];
}
/* Une vértices a menos de eps, redondea y quita triángulos nulos. */
function weld(m, eps) {
  const { v, t } = m, n = v.length / 3, inv = 1 / eps, cap = 1 << Math.ceil(Math.log2(n * 2 + 16)), hs = new Int32Array(cap).fill(-1), id = new Uint32Array(n);
  const q = new Int32Array(n * 3), nv = []; let k = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.round(v[i * 3] * inv), y = Math.round(v[i * 3 + 1] * inv), z = Math.round(v[i * 3 + 2] * inv);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0 & cap - 1, j;
    while ((j = hs[h]) >= 0 && !(q[j * 3] === x && q[j * 3 + 1] === y && q[j * 3 + 2] === z)) h = h + 1 & cap - 1;
    if (j < 0) { j = hs[h] = k++; q[j * 3] = x; q[j * 3 + 1] = y; q[j * 3 + 2] = z; nv.push(x * eps, y * eps, z * eps); }
    id[i] = j;
  }
  const nt = [], ns = [], S = m.s, seen = t.length < 1.2e6 ? new Map() : null, K = k;
  for (let i = 0; i < t.length; i += 3) {
    const a = id[t[i]], b = id[t[i + 1]], c = id[t[i + 2]]; if (a === b || b === c || a === c) continue;
    if (seen) { // dos caras iguales y opuestas se anulan
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), md = a + b + c - lo - hi, even = (a === lo && b === md) || (b === lo && c === md) || (c === lo && a === md), key = (lo * K + md) + ':' + hi, p = seen.get(key);
      if (p && p.length && p[p.length - 1][1] !== even) { const [j] = p.pop(); nt[j] = nt[j + 1] = nt[j + 2] = -1; continue; }
      const r = [nt.length, even]; if (p) p.push(r); else seen.set(key, [r]);
    }
    nt.push(a, b, c); ns.push(S ? S[i / 3] : 0);
  }
  const ft = [], fs = []; for (let i = 0; i < nt.length; i += 3) if (nt[i] >= 0) { ft.push(nt[i], nt[i + 1], nt[i + 2]); fs.push(ns[i / 3]); }
  // quitar vértices sin uso
  const map = new Int32Array(k).fill(-1), v2 = []; let c = 0; for (let i = 0; i < ft.length; i++) { const a = ft[i]; if (map[a] < 0) { map[a] = c++; v2.push(nv[a * 3], nv[a * 3 + 1], nv[a * 3 + 2]); } ft[i] = map[a]; }
  return { v: Float64Array.from(v2), t: Uint32Array.from(ft), s: Uint16Array.from(fs), dirty: m.dirty };
}

/* parts: [{mesh, R, c, hole, src}] → malla final cerrada */
function bake(parts) {
  const sol = [], hol = [];
  parts.forEach((p, i) => {
    let m = transform(p.mesh, p.R, p.c);
    const n = m.t.length / 3; if (p.src !== undefined && p.src !== null) { m = { v: m.v, t: m.t, s: new Uint16Array(n).fill(p.src) }; } else if (!m.s) m.s = new Uint16Array(n);
    (p.hole ? hol : sol).push(prep(m, 1.6e-4, i * 13 + 5));
  });
  let r = unionAll(sol);
  if (hol.length && r.t.length) r = bool(r, unionAll(hol), 1);
  return weld(r, 1e-3);
}

/* ───────── Comprobaciones ───────── */
function openEdges(m) {
  const { t } = m, n = m.v.length / 3, E = new Map(); let bad = 0;
  for (let i = 0; i < t.length; i++) { const a = t[i], b = t[i % 3 === 2 ? i - 2 : i + 1], k = a < b ? a * n + b : b * n + a, s = (E.get(k) || 0) + (a < b ? 1 : -1); E.set(k, s); }
  for (const s of E.values()) if (s) bad += Math.abs(s);
  return bad;
}
function analyse(m) {
  const { v, t } = m, b = bbox(v), z0 = b[2]; let ar = 0, over = 0, base = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, q = t[i + 1] * 3, c = t[i + 2] * 3, ux = v[q] - v[a], uy = v[q + 1] - v[a + 1], uz = v[q + 2] - v[a + 2], x = v[c] - v[a], y = v[c + 1] - v[a + 1], z = v[c + 2] - v[a + 2];
    const nx = uy * z - uz * y, ny = uz * x - ux * z, nz = ux * y - uy * x, L = Math.hypot(nx, ny, nz); if (!L) continue;
    ar += L / 2;
    if (nz / L < -.72) { const top = Math.max(v[a + 2], v[q + 2], v[c + 2]); if (top < z0 + .3) base += -nz / 2; else over += -nz / 2; }
  }
  return { box: b, size: sizeOf(b), vol: Math.abs(volume(m)), area: ar, over, base, tris: t.length / 3 };
}
/* Mejor postura: devuelve la matriz que pone abajo la cara más conveniente. */
function bestPose(m, lim) {
  const { v, t } = m, F = [], cl2 = new Map();
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], x = v[c] - v[a], y = v[c + 1] - v[a + 1], z = v[c + 2] - v[a + 2];
    const nx = uy * z - uz * y, ny = uz * x - ux * z, nz = ux * y - uy * x, L = Math.hypot(nx, ny, nz); if (L < 1e-9) continue;
    const n = [nx / L, ny / L, nz / L]; F.push([n[0], n[1], n[2], L / 2, a, b, c]);
    const k = n.map(q => Math.round(q * 24)).join(), g = cl2.get(k); if (g) { g[3] += L / 2; for (let j = 0; j < 3; j++) g[j] += n[j] * L / 2; } else cl2.set(k, [n[0] * L / 2, n[1] * L / 2, n[2] * L / 2, L / 2]);
  }
  const C = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  for (const g of [...cl2.values()].sort((a, b) => b[3] - a[3]).slice(0, 16)) { const L = Math.hypot(g[0], g[1], g[2]); if (L > 1e-6) C.push([g[0] / L, g[1] / L, g[2] / L]); }
  const step = Math.max(1, Math.floor(F.length / 60000)); let best = null;
  C.forEach((d, ci) => {
    let lo = -Infinity, hi = Infinity; for (let i = 0; i < v.length; i += 3) { const h = v[i] * d[0] + v[i + 1] * d[1] + v[i + 2] * d[2]; if (h > lo) lo = h; if (h < hi) hi = h; }
    let over = 0, base = 0, sup = 0; // sup: superficie en el aire, más cara cuanto más alta
    for (let i = 0; i < F.length; i += step) { const f = F[i], q = f[0] * d[0] + f[1] * d[1] + f[2] * d[2]; if (q < .72) continue; const h = Math.min(v[f[4]] * d[0] + v[f[4] + 1] * d[1] + v[f[4] + 2] * d[2], v[f[5]] * d[0] + v[f[5] + 1] * d[1] + v[f[5] + 2] * d[2], v[f[6]] * d[0] + v[f[6] + 1] * d[1] + v[f[6] + 2] * d[2]); if (h > lo - .3) base += f[3] * q * step; else { over += f[3] * q * step; sup += f[3] * q * step * (1 + (lo - h) / 12); } }
    const H = lo - hi, cost = sup * 1.3 + H * 6 - Math.min(base, 3000) * .55 + (H > lim[2] ? 1e5 : 0) + (base < 25 ? 500 + H * 8 : 0) + (ci === 0 ? -40 : 0);
    if (!best || cost < best.cost) best = { cost, d, over, base };
  });
  // rotación que lleva d a −z
  const [x, y, z] = best.d, c = -z; let R;
  if (c > 1 - 1e-9) R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  else if (c < -1 + 1e-9) R = [1, 0, 0, 0, -1, 0, 0, 0, -1];
  else { const ax = -y, ay = x, s2 = ax * ax + ay * ay, k = (1 - c) / s2; // eje = d × (−z)
    R = [c + ax * ax * k, ax * ay * k, ay, ax * ay * k, c + ay * ay * k, -ax, -ay, ax, c]; }
  return { R, over: best.over, base: best.base };
}

/* Corte plano: segmentos de la sección de la malla en el eje ax, posición p. */
function section(m, ax, p) {
  const { v, t } = m, a = (ax + 1) % 3, b = (ax + 2) % 3, S = [];
  for (let i = 0; i < t.length; i += 3) {
    const I = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], d = I.map(k => v[k + ax] - p); if ((d[0] > 0) === (d[1] > 0) && (d[1] > 0) === (d[2] > 0)) continue;
    const q = []; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; if ((d[k] > 0) !== (d[j] > 0)) { const f = d[k] / (d[k] - d[j]); q.push(v[I[k] + a] + (v[I[j] + a] - v[I[k] + a]) * f, v[I[k] + b] + (v[I[j] + b] - v[I[k] + b]) * f); } }
    if (q.length === 4) S.push(q);
  }
  return S;
}
/* Puntos bien dentro de la sección, para agujeros de unión. */
function pinSpots(S, need, max) {
  if (!S.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of S) { x0 = Math.min(x0, q[0], q[2]); x1 = Math.max(x1, q[0], q[2]); y0 = Math.min(y0, q[1], q[3]); y1 = Math.max(y1, q[1], q[3]); }
  const g = Math.max(.5, Math.max(x1 - x0, y1 - y0) / 220), w = Math.ceil((x1 - x0) / g) + 3, h = Math.ceil((y1 - y0) / g) + 3, a = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) { const y = y0 + (j - 1 + .5) * g, xs = []; for (const q of S) if ((q[1] > y) !== (q[3] > y)) xs.push(q[0] + (q[2] - q[0]) * (y - q[1]) / (q[3] - q[1])); xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / g + .5)); i < w && x0 + (i - 1 + .5) * g < xs[k + 1]; i++) a[j * w + i] = 1; }
  const D = sdf(a, w, h, 0), pts = [];
  for (let n = 0; n < max; n++) {
    let best = -Infinity, bi = -1;
    for (let i = 0; i < D.length; i++) { const r = D[i] * g; if (r < need) continue; let s = Math.min(r, need * 3); if (pts.length) { let dm = Infinity; const x = x0 + (i % w - .5) * g, y = y0 + ((i / w | 0) - .5) * g; for (const p of pts) dm = Math.min(dm, Math.hypot(p[0] - x, p[1] - y)); if (dm < need * 4) continue; s += dm; } if (s > best) { best = s; bi = i; } }
    if (bi < 0) break; pts.push([x0 + (bi % w - .5) * g, y0 + ((bi / w | 0) - .5) * g]);
  }
  return pts;
}
/* Parte una malla en trozos que caben en lim; con agujeros para unirlos con filamento. */
function split(m, lim, pins) {
  const b = bbox(m.v), s = sizeOf(b), n = s.map((x, i) => Math.max(1, Math.ceil(x / lim[i] - 1e-6))), cut = [0, 1, 2].map(a => Array.from({ length: n[a] - 1 }, (_, i) => b[a] + s[a] * (i + 1) / n[a]));
  let M = prep(m, 1.6e-4, 3), nPins = 0;
  if (pins) {
    const P = [];
    for (let a = 0; a < 3; a++) for (const p of cut[a]) {
      const u = (a + 1) % 3, w = (a + 2) % 3, S = section(m, a, p), cu = [b[u], ...cut[u], b[u + 3]], cw = [b[w], ...cut[w], b[w + 3]];
      for (let i = 0; i + 1 < cu.length; i++) for (let j = 0; j + 1 < cw.length; j++) {
        const C = clipSegs(S, cu[i], cw[j], cu[i + 1], cw[j + 1]);
        for (const q of pinSpots(C, 2.4, 2)) { const c = shape('cyl', [2.1, 2.1, 11]), R = a === 0 ? [0, 0, 1, 0, 1, 0, -1, 0, 0] : a === 1 ? [1, 0, 0, 0, 0, 1, 0, -1, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1], o = [0, 0, 0]; o[a] = p; o[u] = q[0]; o[w] = q[1]; P.push(prep(transform(c, R, o), 1.6e-4, 50 + P.length)); nPins++; }
      }
    }
    if (P.length) M = bool(M, unionAll(P), 1);
  }
  const out = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    const g = [i, j, k], lo = g.map((q, a) => q ? cut[a][q - 1] : b[a] - 2), hi = g.map((q, a) => q < n[a] - 1 ? cut[a][q] : b[a + 3] + 2);
    const box = transform(shape('box', lo.map((q, a) => hi[a] - q)), [1, 0, 0, 0, 1, 0, 0, 0, 1], lo.map((q, a) => (q + hi[a]) / 2)), r = weld(bool(M, prep(box, 1e-4, 700 + out.length), 2), 1e-3);
    if (r.t.length) out.push({ mesh: r, cell: g });
  }
  return { parts: out, n, pins: nPins };
}
function clipSegs(S, x0, y0, x1, y1) { // recorta la sección a una celda y la vuelve a cerrar
  const eps = 1e-6, polys = []; // se usa relleno par-impar sobre rejilla, basta con recortar en y y sujetar en x
  for (const q of S) {
    let [ax, ay, bx, by] = q; if ((ay < y0 && by < y0) || (ay > y1 && by > y1)) continue;
    const f = (y) => ax + (bx - ax) * (y - ay) / (by - ay);
    if (ay < y0) { ax = f(y0); ay = y0; } if (ay > y1) { ax = f(y1); ay = y1; }
    const g = (y) => ax + (bx - ax) * (y - ay) / (by - ay);
    if (by < y0) { bx = g(y0); by = y0; } if (by > y1) { bx = g(y1); by = y1; }
    if (Math.abs(ay - by) < eps) continue;
    polys.push([cl(ax, x0, x1), ay, cl(bx, x0, x1), by]);
  }
  return polys;
}

/* ───────── Leer archivos ───────── */
function soup(P) { // Float32/64Array de 9 números por triángulo → malla indexada
  const n = P.length / 3, v = new Float64Array(P.length), t = new Uint32Array(n); for (let i = 0; i < P.length; i++) v[i] = P[i]; for (let i = 0; i < n; i++) t[i] = i;
  return { v, t };
}
function parseSTL(buf) {
  const u = new Uint8Array(buf), dv = new DataView(buf);
  if (u.length >= 84) { const n = dv.getUint32(80, true); if (84 + n * 50 === u.length || (n > 0 && 84 + n * 50 <= u.length && !/^\s*solid[\s\S]*facet/.test(txt(u.subarray(0, 600))))) { const P = new Float32Array(n * 9); for (let i = 0, o = 84; i < n; i++, o += 50) for (let k = 0; k < 9; k++) P[i * 9 + k] = dv.getFloat32(o + 12 + k * 4, true); return soup(P); } }
  const s = txt(u), P = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g; let m; while ((m = re.exec(s))) P.push(+m[1], +m[2], +m[3]);
  P.length -= P.length % 9; if (!P.length) throw new Error('STL vacío'); return soup(P);
}
const txt = u => new TextDecoder('utf-8').decode(u);
function parseOBJ(s) {
  const v = [], t = [];
  for (const l of s.split('\n')) {
    if (l[0] === 'v' && (l[1] === ' ' || l[1] === '\t')) { const p = l.trim().split(/\s+/); v.push(+p[1], +p[2], +p[3]); }
    else if (l[0] === 'f' && (l[1] === ' ' || l[1] === '\t')) { const p = l.trim().split(/\s+/).slice(1).map(q => { const i = parseInt(q, 10); return i < 0 ? v.length / 3 + i : i - 1; }); for (let i = 1; i + 1 < p.length; i++) t.push(p[0], p[i], p[i + 1]); }
  }
  if (!t.length) throw new Error('OBJ vacío'); return { v: Float64Array.from(v), t: Uint32Array.from(t) };
}
async function inflate(u) { const r = new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))); return new Uint8Array(await r.arrayBuffer()); }
function zipList(buf) {
  const u = new Uint8Array(buf), d = new DataView(buf); let e = u.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('ZIP dañado');
  let n = d.getUint16(e + 10, true), o = d.getUint32(e + 16, true); const L = [];
  while (n-- > 0 && d.getUint32(o, true) === 0x02014b50) {
    const m = d.getUint16(o + 10, true), cs = d.getUint32(o + 20, true), us = d.getUint32(o + 24, true), nl = d.getUint16(o + 28, true), xl = d.getUint16(o + 30, true), kl = d.getUint16(o + 32, true), h = d.getUint32(o + 42, true), name = txt(u.subarray(o + 46, o + 46 + nl));
    L.push({ name, size: us, read: async () => { const s = h + 30 + d.getUint16(h + 26, true) + d.getUint16(h + 28, true), c = u.slice(s, s + cs); return m === 0 ? c : inflate(c); } });
    o += 46 + nl + xl + kl;
  }
  return L;
}
async function parse3MF(buf) {
  const files = zipList(buf).filter(f => /\.model$/i.test(f.name)), obj = new Map(); let rootBuild = null, unit = 1;
  const attr = (s, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(s); return m && m[1]; };
  const mat = s => { const a = (s || '').trim().split(/\s+/).map(Number); return a.length === 12 && a.every(isFinite) ? { R: [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]], c: [a[9], a[10], a[11]] } : { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], c: [0, 0, 0] }; };
  for (const f of files) {
    const s = txt(await f.read()), path = '/' + f.name.replace(/^\//, ''), main = /3d\/3dmodel\.model$/i.test(f.name) || files.length === 1;
    if (main) { const un = attr((/<model[^>]*>/.exec(s) || [''])[0], 'unit'); unit = { micron: .001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 }[un] || 1; }
    const re = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
    while ((m = re.exec(s))) {
      const id = attr(m[1], 'id'), body = m[2], o = { comps: [] };
      if (body.includes('<mesh')) {
        const v = [], t = []; let q; const rv = /<vertex\b([^>]*)\/?>/g, rt = /<triangle\b([^>]*)\/?>/g;
        while ((q = rv.exec(body))) v.push(+attr(q[1], 'x'), +attr(q[1], 'y'), +attr(q[1], 'z'));
        while ((q = rt.exec(body))) t.push(+attr(q[1], 'v1'), +attr(q[1], 'v2'), +attr(q[1], 'v3'));
        o.mesh = { v: Float64Array.from(v), t: Uint32Array.from(t) };
      }
      const rc = /<component\b([^>]*)\/?>/g; let c; while ((c = rc.exec(body))) o.comps.push({ id: attr(c[1], 'objectid'), path: attr(c[1], 'p:path') || path, m: mat(attr(c[1], 'transform')) });
      obj.set(path.toLowerCase() + '#' + id, o);
    }
    if (main) { const b = /<build\b[^>]*>([\s\S]*?)<\/build>/.exec(s); if (b) { rootBuild = []; const ri = /<item\b([^>]*)\/?>/g; let i; while ((i = ri.exec(b[1]))) rootBuild.push({ id: attr(i[1], 'objectid'), path: attr(i[1], 'p:path') || path, m: mat(attr(i[1], 'transform')) }); } }
  }
  const get = (r, dep) => { const o = obj.get(r.path.toLowerCase() + '#' + r.id); if (!o || dep > 8) return []; const L = o.mesh && o.mesh.t.length ? [o.mesh] : []; for (const c of o.comps) L.push(...get(c, dep + 1)); return L.map(m => transform(m, r.m.R, r.m.c)); };
  let L = []; for (const i of rootBuild || []) { const g = get(i, 0); if (g.length) L.push(concat(g)); }
  if (!L.length) for (const o of obj.values()) if (o.mesh && o.mesh.t.length) L.push(o.mesh);
  if (!L.length) throw new Error('3MF sin modelos');
  if (unit !== 1) L = L.map(m => transform(m, [unit, 0, 0, 0, unit, 0, 0, 0, unit], [0, 0, 0]));
  return L;
}
/* Repara lo habitual en archivos bajados: vértices sueltos, caras del revés, huecos pequeños. */
function repair(m) {
  const b = bbox(m.v), s = Math.max(...sizeOf(b)) || 1; let r = weldFree(m, s * 1e-6); let open = openEdges(r);
  if (open) { const q = weldFree(m, s * 2e-5), o = openEdges(q); if (o < open) { r = q; open = o; } }
  if (open) { r = orientAll(r); open = openEdges(r); }
  let filled = 0; if (open && open < 40000) { const q = fillHoles(r); filled = q.n; r = q.m; open = openEdges(r); }
  if (volume(r) < 0) r = flip(r);
  return { mesh: { v: r.v, t: r.t }, open, filled };
}
function weldFree(m, eps) { // une sin redondear las coordenadas
  const { v, t } = m, n = v.length / 3, inv = 1 / eps, map = new Map(), id = new Uint32Array(n), nv = []; let k = 0;
  for (let i = 0; i < n; i++) { const key = Math.round(v[i * 3] * inv) * 73856093 + Math.round(v[i * 3 + 1] * inv) * 19349663.5 + Math.round(v[i * 3 + 2] * inv) * 83492791.25; let j = map.get(key); if (j === undefined || Math.abs(nv[j * 3] - v[i * 3]) + Math.abs(nv[j * 3 + 1] - v[i * 3 + 1]) + Math.abs(nv[j * 3 + 2] - v[i * 3 + 2]) > eps * 8) { j = k++; map.set(key, j); nv.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); } id[i] = j; }
  const nt = []; for (let i = 0; i < t.length; i += 3) { const a = id[t[i]], b = id[t[i + 1]], c = id[t[i + 2]]; if (a !== b && b !== c && a !== c) nt.push(a, b, c); }
  return { v: Float64Array.from(nv), t: Uint32Array.from(nt) };
}
function orientAll(m) {
  const t = Uint32Array.from(m.t), n = m.v.length / 3, F = t.length / 3, E = new Map();
  for (let i = 0; i < t.length; i++) { const a = t[i], b = t[i % 3 === 2 ? i - 2 : i + 1], k = a < b ? a * n + b : b * n + a, l = E.get(k); if (l) l.push(i); else E.set(k, [i]); }
  const seen = new Uint8Array(F);
  for (let f0 = 0; f0 < F; f0++) {
    if (seen[f0]) continue; const st = [f0], comp = []; seen[f0] = 1;
    while (st.length) {
      const f = st.pop(); comp.push(f);
      for (let k = 0; k < 3; k++) { const a = t[f * 3 + k], b = t[f * 3 + (k + 1) % 3], l = E.get(a < b ? a * n + b : b * n + a); if (!l || l.length !== 2) continue; const g = (l[0] / 3 | 0) === f ? l[1] / 3 | 0 : l[0] / 3 | 0; if (seen[g]) continue; seen[g] = 1; for (let j = 0; j < 3; j++) if (t[g * 3 + j] === a && t[g * 3 + (j + 1) % 3] === b) { const x = t[g * 3 + 1]; t[g * 3 + 1] = t[g * 3 + 2]; t[g * 3 + 2] = x; break; } st.push(g); }
    }
    let vol = 0; const v = m.v; for (const f of comp) { const a = t[f * 3] * 3, b = t[f * 3 + 1] * 3, c = t[f * 3 + 2] * 3; vol += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]); }
    if (vol < 0) for (const f of comp) { const x = t[f * 3 + 1]; t[f * 3 + 1] = t[f * 3 + 2]; t[f * 3 + 2] = x; }
  }
  return { v: m.v, t };
}
function fillHoles(m) {
  const t = Array.from(m.t), n = m.v.length / 3, E = new Map(), v = m.v; let cnt = 0;
  for (let i = 0; i < t.length; i++) { const a = t[i], b = t[i % 3 === 2 ? i - 2 : i + 1], r = E.get(b * n + a); if (r) { if (r === 1) E.delete(b * n + a); else E.set(b * n + a, r - 1); } else E.set(a * n + b, (E.get(a * n + b) || 0) + 1); }
  const nx = new Map(); for (const k of E.keys()) { const a = Math.floor(k / n), b = k % n; (nx.get(b) || nx.set(b, []).get(b)).push(a); } // recorre al revés
  for (const s of [...nx.keys()]) while (nx.get(s) && nx.get(s).length) {
    const l = [s]; let p = s, g = 0;
    while (g++ < 1e5) { const o = nx.get(p); if (!o || !o.length) break; p = o.pop(); if (p === s) break; const j = l.indexOf(p); if (j >= 0) { const c = l.splice(j); fill(c); } l.push(p); }
    if (p === s && l.length > 2) fill(l);
  }
  function fill(l) {
    if (l.length < 3) return; let N = [0, 0, 0]; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[j] * 3, b = l[i] * 3; N[0] += (v[a + 1] - v[b + 1]) * (v[a + 2] + v[b + 2]); N[1] += (v[a + 2] - v[b + 2]) * (v[a] + v[b]); N[2] += (v[a] - v[b]) * (v[a + 1] + v[b + 1]); }
    const ab = N.map(Math.abs), ax = ab[0] > ab[1] && ab[0] > ab[2] ? 0 : ab[1] > ab[2] ? 1 : 2; let a = (ax + 1) % 3, b = (ax + 2) % 3; if (N[ax] < 0) { const k = a; a = b; b = k; }
    const T = triangulate([l.map((_, i) => i)], l.map(i => v[i * 3 + a]), l.map(i => v[i * 3 + b])); for (const i of T) t.push(l[i]); cnt++;
  }
  return { m: { v, t: Uint32Array.from(t) }, n: cnt };
}

/* ───────── Escribir archivos ───────── */
function writeSTL(m, off) {
  const { v, t } = m, n = t.length / 3, b = new ArrayBuffer(84 + n * 50), d = new DataView(b), h = 'Taller JOY - pieza en milimetros'; off = off || [0, 0, 0];
  for (let i = 0; i < h.length; i++) d.setUint8(i, h.charCodeAt(i)); d.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const a = t[i * 3] * 3, q = t[i * 3 + 1] * 3, c = t[i * 3 + 2] * 3, ux = v[q] - v[a], uy = v[q + 1] - v[a + 1], uz = v[q + 2] - v[a + 2], x = v[c] - v[a], y = v[c + 1] - v[a + 1], z = v[c + 2] - v[a + 2];
    let nx = uy * z - uz * y, ny = uz * x - ux * z, nz = ux * y - uy * x; const L = Math.hypot(nx, ny, nz) || 1;
    d.setFloat32(o, nx / L, true); d.setFloat32(o + 4, ny / L, true); d.setFloat32(o + 8, nz / L, true);
    [a, q, c].forEach((k, j) => { for (let e = 0; e < 3; e++) d.setFloat32(o + 12 + j * 12 + e * 4, v[k + e] + off[e], true); });
  }
  return b;
}
function crc(u) { let c = -1; for (let i = 0; i < u.length; i++) { c ^= u[i]; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return (c ^ -1) >>> 0; }
let CT = null;
function crcFast(u) { if (!CT) { CT = new Uint32Array(256); for (let i = 0; i < 256; i++) CT[i] = crc0(i); } let c = -1; for (let i = 0; i < u.length; i++) c = CT[(c ^ u[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; }
function crc0(i) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; return c >>> 0; }
function writeZIP(files) { // [{name, data: Uint8Array}] sin comprimir
  const E = new TextEncoder(), P = [], C = []; let o = 0;
  for (const f of files) {
    const n = E.encode(f.name), k = crcFast(f.data), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true); h.setUint32(14, k, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 0x21, true); c.setUint32(16, k, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, n.length, true); c.setUint32(42, o, true);
    P.push(new Uint8Array(h.buffer), n, f.data); C.push(new Uint8Array(c.buffer), n); o += 30 + n.length + f.data.length;
  }
  const cs = C.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, o, true);
  const all = [...P, ...C, new Uint8Array(e.buffer)], r = new Uint8Array(o + cs + 22); let q = 0; for (const x of all) { r.set(x, q); q += x.length; } return r;
}

/* Placa con relieve a partir de una rejilla de alturas (litofanía), de pie. */
function relief(H, w, h, W, base) { // H: Float32Array de alturas en mm (w×h, fila 0 arriba), W: ancho en mm
  const b = new MB(), px = W / (w - 1), Hh = px * (h - 1), top = [], bot = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) top.push(b.p(x * px, -(base + H[y * w + x]), Hh - y * px));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y === 0 || x === 0 || y === h - 1 || x === w - 1) bot[y * w + x] = b.p(x * px, 0, Hh - y * px);
  for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) { const i = y * w + x; if ((x + y) % 2) b.q(top[i], top[i + w], top[i + w + 1], top[i + 1]); else { b.f(top[i], top[i + w], top[i + 1]); b.f(top[i + 1], top[i + w], top[i + w + 1]); } }
  const R = []; for (let x = 0; x < w - 1; x++) R.push(x); for (let y = 0; y < h - 1; y++) R.push(y * w + w - 1); for (let x = w - 1; x > 0; x--) R.push((h - 1) * w + x); for (let y = h - 1; y > 0; y--) R.push(y * w);
  for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; b.q(top[p], top[q], bot[q], bot[p]); }
  const c = b.p(W / 2, 0, Hh / 2); for (let i = 0; i < R.length; i++) b.f(bot[R[i]], bot[R[(i + 1) % R.length]], c);
  const m = b.mesh(); return volume(m) < 0 ? flip(m) : m;
}

/* Rotaciones: grados XYZ ↔ matriz (R = Rz·Ry·Rx) */
function rot(r) { const [a, b, c] = r.map(x => (x || 0) * PI / 180), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c); return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca]; }
function euler(R) { const b = Math.asin(cl(-R[6], -1, 1)), k = 180 / PI; let a, c; if (Math.abs(R[6]) < .999999) { a = Math.atan2(R[7], R[8]); c = Math.atan2(R[3], R[0]); } else { a = Math.atan2(-R[5], R[4]); c = 0; } return [a, b, c].map(x => { const d = Math.round(x * k * 1000) / 1000; return d === 0 ? 0 : d; }); }
const mul = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return r; };
const app = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];

/* Reparte rectángulos {w, d} en camas de lado W: cada uno va al hueco libre más cercano al frente y a la izquierda */
function pack(L, W, gap) {
  const camas = [];
  for (const q of L.slice().sort((a, b) => b.d - a.d || b.w - a.w)) {
    let sitio = null;
    for (const c of camas) {
      const xs = [...new Set([0, ...c.map(r => r.x + r.w + gap)])].sort((a, b) => a - b), ys = [...new Set([0, ...c.map(r => r.y + r.d + gap)])].sort((a, b) => a - b);
      busca: for (const y of ys) if (y + q.d <= W + .01) for (const x of xs) if (x + q.w <= W + .01 && c.every(r => x + q.w + gap <= r.x + .001 || r.x + r.w + gap <= x + .001 || y + q.d + gap <= r.y + .001 || r.y + r.d + gap <= y + .001)) { sitio = [c, x, y]; break busca; }
      if (sitio) break;
    }
    if (!sitio) { camas.push([]); sitio = [camas[camas.length - 1], 0, 0]; }
    sitio[0].push({ ...q, x: sitio[1], y: sitio[2] });
  }
  return camas;
}

/* ───────── Trabajos (los ejecuta el Worker, o la página si no hay Worker) ───────── */
const DONE = new Map();
/* n = {mesh} o {key, k:[x,y,z], parts:[{n, R, c, hole, src}]}; un grupo sale centrado y con su tamaño natural */
function run(n) {
  if (!n.parts) return { mesh: n.mesh };
  let r = DONE.get(n.key);
  if (!r) {
    const m = bake(n.parts.map(p => ({ mesh: run(p.n).mesh, R: p.R, c: p.c, hole: p.hole, src: p.src }))), b = bbox(m.v), off = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2);
    for (let i = 0; i < m.v.length; i += 3) for (let j = 0; j < 3; j++) m.v[i + j] -= off[j];
    r = { mesh: m, nat: sizeOf(b), off }; if (n.key) { DONE.set(n.key, r); if (DONE.size > 260) DONE.delete(DONE.keys().next().value); }
  }
  const k = n.k; if (!k || k.every(x => x === 1)) return r;
  const v = Float64Array.from(r.mesh.v); for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) v[i + j] *= k[j];
  const m = { v, t: r.mesh.t, s: r.mesh.s, dirty: r.mesh.dirty }; return { mesh: k[0] * k[1] * k[2] < 0 ? flip(m) : m, nat: r.nat, off: r.off };
}
async function job(q) {
  if (q.do === 'bake') { const r = run(q.tree); return { mesh: r.mesh, nat: r.nat, off: r.off, info: q.info ? analyse(r.mesh) : null, open: q.info ? openEdges(r.mesh) : 0 }; }
  if (q.do === 'split') return split(q.mesh, q.lim, q.pins);
  if (q.do === 'pose') return bestPose(q.mesh, q.lim);
  if (q.do === 'read') return readFile(q.name, q.buf);
  throw new Error('trabajo desconocido');
}
/* Cualquier archivo de modelo → [{name, mesh, open, filled}] */
/* Formato del archivo: por su extensión y, si no la trae, por lo que hay dentro */
function formato(name, buf) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name) || ['', ''])[1].toLowerCase(), u = new Uint8Array(buf); if (['stl', 'obj', '3mf', 'zip'].includes(ext)) return ext;
  if (u.length > 30 && u[0] === 80 && u[1] === 75 && u[2] === 3) return zipList(buf).some(f => /3dmodel\.model$/i.test(f.name)) ? '3mf' : 'zip';
  if (u.length > 84 && u.length === 84 + 50 * new DataView(buf).getUint32(80, true)) return 'stl';
  const t = txt(u.subarray(0, 4000)); return /^\s*solid\b/.test(t) ? 'stl' : /^\s*v\s+-?[\d.]/m.test(t) ? 'obj' : '';
}
async function readFile(name, buf) {
  const ext = formato(name, buf), base = name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, ''), out = [];
  const put = (n, m) => { const r = repair(m); if (r.mesh.t.length) out.push({ name: n, mesh: r.mesh, open: r.open, filled: r.filled }); };
  if (ext === 'stl') put(base, parseSTL(buf));
  else if (ext === 'obj') put(base, parseOBJ(txt(new Uint8Array(buf))));
  else if (ext === '3mf') { const L = await parse3MF(buf); L.forEach((m, i) => put(L.length > 1 ? base + ' ' + (i + 1) : base, m)); }
  else if (ext === 'zip') { const F = zipList(buf).filter(f => /\.(stl|obj|3mf)$/i.test(f.name) && !/__MACOSX/.test(f.name)).slice(0, 40); if (!F.length) throw new Error('El ZIP no trae ningún STL, OBJ ni 3MF'); for (const f of F) { const u = await f.read(); for (const r of await readFile(f.name, u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength))) out.push(r); } }
  else throw new Error('Solo abro STL, OBJ, 3MF y ZIP');
  if (!out.length) throw new Error('El archivo está vacío'); return out;
}

root.K = { brick, brickSize, brickOpts, brickCells, brickStuds, TIPOS, BR, pack, job, run, readFile, MB, bbox, sizeOf, volume, flip, transform, fit, concat, triangulate, areaOf, inside2, nest, simplify, smooth, openSmooth, trace, sdf, implicit, extrude, lathe, sweep, shape, segs, bvh, rayAll, winding, prep, bool, shells, resolve, cleanPolys, crosses, offset, rounded, norm2, flat, FLAT, unionAll, weld, bake, openEdges, analyse, bestPose, section, pinSpots, split, parseSTL, parseOBJ, parse3MF, zipList, repair, writeSTL, writeZIP, relief, rot, euler, mul, app, cl, rng, get fails() { return fails; } };
if (typeof module !== 'undefined' && module.exports) module.exports = root.K;
})(typeof self !== 'undefined' ? self : globalThis);

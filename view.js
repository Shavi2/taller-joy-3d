/* view.js — vista 3D (WebGL 2): cama y cubo de 120 mm, piezas con aspecto de PLA por capas,
   corte por capas con relleno a la vista, sombras y selección de piezas. */
(function (root) {
'use strict';
const K = root.K, PI = Math.PI;

/* ── Matrices 4×4 por columnas ── */
const m4 = {
  mul(a, b) { const r = new Float32Array(16); for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3]; return r; },
  persp(f, as, n, z) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, c, u) {
    const z = nrm(sub(e, c)), x = nrm(crs(u, z)), y = crs(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  },
  from(R, c) { return new Float32Array([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, c[0], c[1], c[2], 1]); },
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const I9 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/* Malla → triángulos sueltos con normales suaves salvo en aristas marcadas. */
function display(m, crease) {
  const { v, t } = m, F = t.length / 3, pos = new Float32Array(F * 9), nor = new Float32Array(F * 9), src = new Float32Array(F * 3), fn = new Float32Array(F * 3);
  for (let f = 0; f < F; f++) {
    const a = t[f * 3] * 3, b = t[f * 3 + 1] * 3, c = t[f * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) { pos[f * 9 + k] = v[a + k]; pos[f * 9 + 3 + k] = v[b + k]; pos[f * 9 + 6 + k] = v[c + k]; }
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], x = v[c] - v[a], y = v[c + 1] - v[a + 1], z = v[c + 2] - v[a + 2];
    fn[f * 3] = uy * z - uz * y; fn[f * 3 + 1] = uz * x - ux * z; fn[f * 3 + 2] = ux * y - uy * x;
    if (m.s) src[f * 3] = src[f * 3 + 1] = src[f * 3 + 2] = m.s[f];
  }
  if (F > 260000) { for (let f = 0; f < F; f++) for (let k = 0; k < 9; k++) nor[f * 9 + k] = fn[f * 3 + k % 3]; return { pos, nor, src, n: F * 3 }; }
  const n = v.length / 3, st = new Uint32Array(n + 1), cc = Math.cos((crease || 32) * PI / 180), ln = new Float32Array(F);
  for (let i = 0; i < t.length; i++) st[t[i] + 1]++; for (let i = 0; i < n; i++) st[i + 1] += st[i];
  const fill = st.slice(), inc = new Uint32Array(t.length); for (let i = 0; i < t.length; i++) inc[fill[t[i]]++] = i / 3 | 0;
  for (let f = 0; f < F; f++) ln[f] = Math.hypot(fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2]) || 1e-12;
  for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) {
    const p = t[f * 3 + k]; let x = 0, y = 0, z = 0; const fx = fn[f * 3], fy = fn[f * 3 + 1], fz = fn[f * 3 + 2], L = ln[f];
    const e = Math.min(st[p + 1], st[p] + 64);
    for (let j = st[p]; j < e; j++) { const g = inc[j], gx = fn[g * 3], gy = fn[g * 3 + 1], gz = fn[g * 3 + 2]; if (fx * gx + fy * gy + fz * gz >= cc * L * ln[g]) { x += gx; y += gy; z += gz; } }
    if (!x && !y && !z) { x = fx; y = fy; z = fz; }
    const l = Math.hypot(x, y, z) || 1; nor[f * 9 + k * 3] = x / l; nor[f * 9 + k * 3 + 1] = y / l; nor[f * 9 + k * 3 + 2] = z / l;
  }
  return { pos, nor, src, n: F * 3 };
}

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in float s;
uniform mat4 uM,uVP,uLP; out vec3 vW,vN; out vec4 vL; flat out int vS;
void main(){ vec4 w=uM*vec4(p,1.); vW=w.xyz; vN=mat3(uM)*n; vL=uLP*w; vS=int(s+.5); gl_Position=uVP*w; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW,vN; in vec4 vL; flat in int vS; out vec4 o;
uniform vec3 uEye,uCol,uKey; uniform float uClip,uGlow,uAlpha,uSel,uLim,uOver,uBed,uUsePal,uNight,uPxr; uniform sampler2D uPal,uTex; uniform sampler2DShadow uSh;
float line(float z,float S){ float g=abs(fract(z/S)-.5)*2.; return smoothstep(.45,1.,g); }
float shade(vec3 n){ vec3 q=vL.xyz/vL.w*.5+.5; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.) return 1.; float b=.0011+.0022*(1.-max(dot(n,uKey),0.)); float s=0.; const vec2 k[8]=vec2[8](vec2(.2,-.9),vec2(-.8,-.4),vec2(.7,.5),vec2(-.3,.8),vec2(.9,-.2),vec2(-.6,.3),vec2(.1,.4),vec2(-.1,-.3)); for(int i=0;i<8;i++) s+=texture(uSh,vec3(q.xy+k[i]*.0032,q.z-b)); return s/8.; }
void main(){
  if(vW.z>uClip) discard;
  vec3 V=normalize(uEye-vW), n=normalize(vN); bool front=gl_FrontFacing; if(!front) n=-n;
  vec3 c=uUsePal>.5?texelFetch(uPal,ivec2(vS&255,0),0).rgb:uCol;
  if(uBed>.5){ vec2 u=vW.xy/136.+.5; vec4 t=texture(uTex,vec2(u.x,1.-u.y)); if(n.z>.9&&vW.z>-.4) c=t.rgb; }
  c=pow(c,vec3(2.2));
  if(!front&&uClip<900.){ // corte: se ve el relleno
    vec3 q=uEye+(vW-uEye)*((uClip-uEye.z)/(vW.z-uEye.z)); vec2 g=vec2(q.x+q.y,q.x-q.y)*.7071/5.; vec2 d=abs(fract(g)-.5)*5.; vec2 a=fwidth(g)*5.; float l=max(1.-smoothstep(.3-a.x*.5,.3+a.x*.5+.02,abs(d.x-2.5)),1.-smoothstep(.3-a.y*.5,.3+a.y*.5+.02,abs(d.y-2.5)));
    o=vec4(pow(mix(c*.2,c*.95,l),vec3(1./2.2)),1.); return; }
  float sh=shade(n), up=n.z*.5+.5;
  float rib=0.;
  if(uBed<.5){ float px=max(fwidth(vW.z),1e-4), k=max(log2(px*4.2/.2),0.), S=.2*exp2(floor(k)), f=smoothstep(.35,1.,fract(k)); float side=1.-n.z*n.z; if(k<=0.) f=0.;
    rib=mix(line(vW.z,S),line(vW.z,S*2.),f)*side; float t=fract(vW.z/S)-.5; n=normalize(n+vec3(0.,0.,t*.34*side*(1.-f))); }
  float kd=max(dot(n,uKey),0.)*sh, fl=max(dot(n,normalize(vec3(.8,.25,.35))),0.), H=pow(max(dot(n,normalize(uKey+V)),0.),38.)*sh, rim=pow(1.-max(dot(n,V),0.),3.);
  vec3 sky=mix(vec3(.62,.8,1.),vec3(.34,.5,.72),uNight), gr=mix(vec3(.3,.29,.33),vec3(.12,.15,.22),uNight);
  vec3 L=mix(gr,sky,up)*.62+vec3(1.,.96,.88)*kd*1.28+vec3(.75,.85,1.)*fl*.2;
  vec3 r=c*L*(1.-.17*rib)+vec3(1.)*H*(uBed>.5?.03:.13)+sky*rim*(uBed>.5?.02:.1);
  if(uOver>.5&&front&&vN.z<-.72*length(vN)&&vW.z>.35) r=mix(r,vec3(1.,.28,.02),.8);
  if(uLim>.5&&(abs(vW.x)>60.02||abs(vW.y)>60.02||vW.z>120.02||vW.z<-.02)){ float st=step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)/(13.*uPxr))); r=mix(vec3(.86,.03,.02)*(.55+.6*kd),vec3(1.)*(.55+.45*kd),st*.82); }
  r+=uSel*vec3(.05,.07,.1)*clamp(dot(r,vec3(.33))*5.,.15,1.);
  if(uGlow>.5&&uClip-vW.z<.9) r=mix(r,vec3(1.,.86,.35)*1.5,smoothstep(.9,0.,uClip-vW.z));
  float a=uAlpha; if(uAlpha<1.){ float st=step(.5,fract((gl_FragCoord.x-gl_FragCoord.y)/(11.*uPxr))); r=mix(vec3(.16,.2,.26),vec3(.85,.9,.95),st*.55)*(.5+.6*kd+.2*up); a=uAlpha+rim*.35; }
  r=r/(1.+max(max(r.r,max(r.g,r.b))-1.,0.)*.6);
  o=vec4(pow(clamp(r,0.,1.),vec3(1./2.2))*a,a);
}`;
const VD = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 uM,uVP; out float z; void main(){ vec4 w=uM*vec4(p,1.); z=w.z; gl_Position=uVP*w; }`;
const FD = `#version 300 es
precision highp float; in float z; uniform float uClip; void main(){ if(z>uClip) discard; }`;
const VL = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec2 k; uniform mat4 uVP; uniform vec2 uRes; uniform float uW; out float vD;
void main(){ vec4 A=uVP*vec4(a,1.),B=uVP*vec4(b,1.); vec2 p=A.xy/A.w*uRes,q=B.xy/B.w*uRes; vec2 d=normalize(q-p+1e-6),n=vec2(-d.y,d.x); vec4 P=k.x<.5?A:B; vD=k.x*length(b-a); P.xy+=(n*k.y+d*(k.x*2.-1.)*.5)*uW/uRes*P.w; gl_Position=P; }`;
const FL = `#version 300 es
precision highp float; uniform vec4 uC; uniform float uDash; in float vD; out vec4 o; void main(){ if(uDash>0.&&fract(vD/uDash)>.55) discard; o=vec4(uC.rgb*uC.a,uC.a); }`;

const hex = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); };

class View {
  constructor(canvas) {
    this.c = canvas; this.items = []; this.lines = []; this.clip = 999; this.glow = false; this.over = false; this.lim = true; this.night = false; this.bed = true; this.cube = true; this.cubeCol = [1, 1, 1, .85];
    this.cam = { t: [0, 0, 34], yaw: -.62, pit: .46, d: 330 }; this.goal = null; this.cbs = []; this.shift = [0, 0];
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) { this.dead = true; return; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); for (const i of this.items) i.g.buf = null; this.bedG = null; this.draw(); });
    this.init();
  }
  init() {
    const gl = this.gl, pr = (v, f) => {
      const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
    };
    this.P = pr(VS, FS); this.D = pr(VD, FD); this.L = pr(VL, FL);
    const S = this.SS = 1536; this.shT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, S, S, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    this.shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.pal = gl.createTexture(); this.palette([[1, .8, .1]]); this.bedTexture();
    this.lb = gl.createBuffer(); this.lv = gl.createVertexArray(); gl.bindVertexArray(this.lv); gl.bindBuffer(gl.ARRAY_BUFFER, this.lb); for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); } gl.bindVertexArray(null);
    this.key = nrm([-.42, -.5, .95]); this.lightVP = m4.mul(m4.ortho(118, 10, 620), m4.look(add([0, 0, 40], this.key, 320), [0, 0, 40], [0, 1, 0]));
  }
  palette(cols) {
    const gl = this.gl, d = new Uint8Array(256 * 4).fill(200); cols.forEach((c, i) => { if (i < 256) for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(c[k] * 255); });
    gl.bindTexture(gl.TEXTURE_2D, this.pal); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }
  bedTexture() {
    const gl = this.gl, n = 1536, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), k = n / 136, P = a => (a + 68) * k;
    x.fillStyle = this.night ? '#1c2a35' : '#33424f'; x.fillRect(0, 0, n, n);
    for (let i = -60; i <= 60; i += 5) { const big = i % 60 === 0, mid = i % 10 === 0; x.strokeStyle = big ? 'rgba(255,255,255,.62)' : mid ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.07)'; x.lineWidth = big ? 5 : 2.5; x.beginPath(); x.moveTo(P(i), P(-60)); x.lineTo(P(i), P(60)); x.moveTo(P(-60), P(i)); x.lineTo(P(60), P(i)); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.72)'; x.textAlign = 'center'; x.textBaseline = 'middle'; const F = "'M PLUS Rounded 1c', ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif";
    x.font = `800 ${3.1 * k}px ${F}`; for (let i = 0; i <= 120; i += 20) { x.fillText(i, P(i - 60), P(63.6)); x.save(); x.translate(P(-63.6), P(60 - i)); x.rotate(-PI / 2); if (i) x.fillText(i, 0, 0); x.restore(); }
    if (!this.bedT) this.bedT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.bedT); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  geo(mesh, crease) { return { mesh, d: null, buf: null, crease }; }
  upload(g) {
    if (g.buf) return g.buf; const gl = this.gl, d = g.d || (g.d = display(g.mesh, g.crease)), va = gl.createVertexArray(); gl.bindVertexArray(va); const bs = [];
    for (const [i, a, n] of [[0, d.pos, 3], [1, d.nor, 3], [2, d.src, 1]]) { const b = gl.createBuffer(); bs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); }
    gl.bindVertexArray(null); return g.buf = { va, n: d.n, bs };
  }
  free(g) { if (g && g.buf) { const gl = this.gl; gl.deleteVertexArray(g.buf.va); g.buf.bs.forEach(b => gl.deleteBuffer(b)); g.buf = null; } }
  /* items: [{id, g, R, c, col:'#hex' | null (usa paleta), hole, sel}] */
  set(items) { this.items = items; this.draw(); }
  eye(cam) { const k = cam || this.cam, c = Math.cos(k.pit); return add(k.t, [Math.sin(k.yaw) * c, -Math.cos(k.yaw) * c, Math.sin(k.pit)], k.d); }
  size() { const c = this.c, r = Math.min(devicePixelRatio || 1, 2.5), w = Math.max(2, Math.round(c.clientWidth * r)), h = Math.max(2, Math.round(c.clientHeight * r)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } this.r = r; return [w, h]; }
  draw() { if (this.req || this.dead) return; this.req = requestAnimationFrame(t => { this.req = 0; this.step(t); this.render(); }); }
  step(t) {
    if (this.goal) { const g = this.goal, k = this.cam, f = this.quiet ? 1 : 1 - Math.pow(.001, Math.min(.05, (t - (g.at || t)) / 1000 || .016)); g.at = t; let dy = g.yaw - k.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); k.yaw += dy * f; k.pit += (g.pit - k.pit) * f; k.d += (g.d - k.d) * f; for (let i = 0; i < 3; i++) k.t[i] += (g.t[i] - k.t[i]) * f; if (Math.abs(dy) + Math.abs(g.pit - k.pit) < .002 && Math.abs(g.d - k.d) < .2 && Math.hypot(...sub(g.t, k.t)) < .1) { Object.assign(k, { yaw: g.yaw, pit: g.pit, d: g.d, t: g.t.slice() }); this.goal = null; } this.draw(); }
    if (this.anim) { const a = this.anim, p = Math.min(1, (t - (a.t0 = a.t0 || t)) / a.ms), e = p < 1 ? p * (2 - p) : 1; this.clip = a.h0 + (a.h - a.h0) * e; this.glow = p < 1; if (p >= 1) { this.anim = null; this.clip = a.end === undefined ? 999 : a.end; this.glow = false; if (a.done) a.done(); } if (this.onClip) this.onClip(this.clip); this.draw(); }
  }
  print(h, ms) { if (this.quiet || !h) { this.clip = 999; this.glow = false; this.draw(); return; } this.anim = { h0: 0, h: h + .5, ms: ms || 1100 }; this.clip = 0; this.draw(); }
  matrices(w, h) {
    const e = this.eye(), P = m4.persp(this.fov(w / h), w / h, 5, 3000); P[8] = this.shift[0]; P[9] = this.shift[1];
    this.V = m4.look(e, this.cam.t, [0, 0, 1]); this.VP = m4.mul(P, this.V); this.E = e; this.W = w; this.H = h;
  }
  fov(as) { return as < 1 ? 2 * Math.atan(Math.tan(.29) / Math.max(as, .45) * .86) : .58; }
  render(bg) {
    if (this.dead || this.lost) return; const gl = this.gl, [w, h] = this.fixed || this.size(); this.matrices(w, h);
    const all = this.items.filter(i => i.g && !i.hide), op = all.filter(i => !i.hole), ho = all.filter(i => i.hole);
    if (this.bed && !this.bedG) { const P = K.shape('box', [136, 136, 3], { r: 9 }), T = K.transform(K.shape('box', [40, 14, 3], { r: 6 }), I9, [0, -70, 0]); this.bedG = this.geo(K.bake([{ mesh: P, R: I9, c: [0, 0, -1.52] }, { mesh: T, R: I9, c: [0, 0, -1.52] }])); }
    // sombra
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shF); gl.viewport(0, 0, this.SS, this.SS); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    gl.useProgram(this.D.p); gl.uniformMatrix4fv(this.D.u.uVP, false, this.lightVP); gl.uniform1f(this.D.u.uClip, this.clip);
    for (const i of op) { const b = this.upload(i.g); gl.uniformMatrix4fv(this.D.u.uM, false, m4.from(i.R || I9, i.c || [0, 0, 0])); gl.bindVertexArray(b.va); gl.drawArrays(gl.TRIANGLES, 0, b.n); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // escena
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = this.P.u; gl.useProgram(this.P.p); gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniformMatrix4fv(u.uLP, false, this.lightVP); gl.uniform3fv(u.uEye, this.E); gl.uniform3fv(u.uKey, this.key); gl.uniform1f(u.uNight, this.night ? 1 : 0); gl.uniform1f(u.uPxr, this.r || 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shT); gl.uniform1i(u.uSh, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.pal); gl.uniform1i(u.uPal, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.bedT); gl.uniform1i(u.uTex, 2); gl.activeTexture(gl.TEXTURE0);
    const put = (i, a) => { const b = this.upload(i.g); gl.uniformMatrix4fv(u.uM, false, m4.from(i.R || I9, i.c || [0, 0, 0])); gl.uniform1f(u.uUsePal, i.col ? 0 : 1); if (i.col) gl.uniform3fv(u.uCol, hex(i.col)); gl.uniform1f(u.uAlpha, a); gl.uniform1f(u.uSel, i.sel ? 1 : 0); gl.bindVertexArray(b.va); gl.drawArrays(gl.TRIANGLES, 0, b.n); };
    if (this.bed) { gl.uniform1f(u.uBed, 1); gl.uniform1f(u.uClip, 999); gl.uniform1f(u.uGlow, 0); gl.uniform1f(u.uOver, 0); gl.uniform1f(u.uLim, 0); put({ g: this.bedG, col: this.night ? '#1c2a35' : '#33424f' }, 1); }
    gl.uniform1f(u.uBed, 0); gl.uniform1f(u.uClip, this.clip); gl.uniform1f(u.uGlow, this.glow ? 1 : 0); gl.uniform1f(u.uOver, this.over ? 1 : 0); gl.uniform1f(u.uLim, this.lim ? 1 : 0);
    for (const i of op) put(i, 1);
    const seg = [...this.lines]; if (this.cube) seg.push(...this.cubeLines());
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (ho.length) { gl.depthMask(false); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); for (const i of ho) put(i, i.sel ? .62 : .5); gl.disable(gl.CULL_FACE); gl.depthMask(true); }
    if (seg.length) this.drawLines(seg, w, h);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
    if (!this.fixed) for (const f of this.cbs) f(this);
  }
  cubeLines() {
    const c = this.cubeCol, a = 60, z = 120, P = [[-a, -a], [a, -a], [a, a], [-a, a]], r = [], e = this.E;
    P.forEach((p, i) => { const q = P[(i + 1) % 4], far = (p[0] + q[0]) / 2 * e[0] + (p[1] + q[1]) / 2 * e[1] < 0; r.push({ a: [...p, z], b: [...q, z], c: [c[0], c[1], c[2], c[3] * (far ? .8 : .5)], w: 1.6 }); const near = p[0] * e[0] + p[1] * e[1] > 60 * Math.hypot(e[0], e[1]) * .9; r.push({ a: [...p, 0], b: [...p, z], c: [c[0], c[1], c[2], c[3] * (near ? .28 : .8)], w: 1.6 }); });
    return r;
  }
  drawLines(S, w, h) {
    const gl = this.gl, u = this.L.u; gl.useProgram(this.L.p); gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniform2f(u.uRes, w / 2, h / 2); gl.bindVertexArray(this.lv); gl.bindBuffer(gl.ARRAY_BUFFER, this.lb); gl.depthMask(false);
    for (const s of S) {
      const v = []; for (const [k, y] of [[0, -.5], [0, .5], [1, .5], [0, -.5], [1, .5], [1, -.5]]) v.push(...s.a, ...s.b, k, y * 2);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW); gl.uniform4fv(u.uC, s.c); gl.uniform1f(u.uW, (s.w || 1.5) * (this.r || 1)); gl.uniform1f(u.uDash, s.dash || 0); if (s.top) gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, 6); if (s.top) gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(true);
  }
  /* mm → píxeles CSS del lienzo */
  project(p) { const m = this.VP; if (!m) return null; const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= 0) return null; const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w; return [(x * .5 + .5) * this.c.clientWidth, (.5 - y * .5) * this.c.clientHeight]; }
  ray(px, py) {
    const w = this.c.clientWidth, h = this.c.clientHeight, t = Math.tan(this.fov(w / h) / 2), x = (px / w * 2 - 1 + this.shift[0]) * t * w / h, y = (1 - py / h * 2 + this.shift[1]) * t, V = this.V;
    return { o: this.eye(), d: nrm([V[0] * x + V[1] * y - V[2], V[4] * x + V[5] * y - V[6], V[8] * x + V[9] * y - V[10]]) };
  }
  pick(px, py) {
    if (!this.V) return null; const r = this.ray(px, py); let best = null;
    for (const i of this.items) {
      if (!i.g || i.hide || i.id === undefined) continue; const g = i.g; g.tree = g.tree || K.bvh(g.mesh); const R = i.R || I9, c = i.c || [0, 0, 0], q = sub(r.o, c);
      const o = [R[0] * q[0] + R[3] * q[1] + R[6] * q[2], R[1] * q[0] + R[4] * q[1] + R[7] * q[2], R[2] * q[0] + R[5] * q[1] + R[8] * q[2]], d = [R[0] * r.d[0] + R[3] * r.d[1] + R[6] * r.d[2], R[1] * r.d[0] + R[4] * r.d[1] + R[7] * r.d[2], R[2] * r.d[0] + R[5] * r.d[1] + R[8] * r.d[2]];
      K.rayAll(g.mesh, g.tree, o, d, (f, D) => { if (!best || D < best.D) best = { D, id: i.id, p: add(r.o, r.d, D) }; });
    }
    return best;
  }
  /* Punto donde el rayo del cursor corta un plano (por defecto horizontal) */
  onPlane(px, py, p, n) { const r = this.ray(px, py), k = dot(r.d, n); if (Math.abs(k) < 1e-4) return null; const t = dot(sub(p, r.o), n) / k; return t > 0 ? add(r.o, r.d, t) : null; }
  orbit(dx, dy) { this.goal = null; this.touched = true; this.cam.yaw -= dx * .008; this.cam.pit = Math.min(1.55, Math.max(-.35, this.cam.pit + dy * .008)); this.draw(); }
  pan(dx, dy) { this.goal = null; this.touched = true; const k = this.cam.d * Math.tan(this.fov(this.c.clientWidth / this.c.clientHeight) / 2) * 2 / this.c.clientHeight, V = this.V; for (let i = 0; i < 3; i++) this.cam.t[i] += (-V[i * 4] * dx + V[i * 4 + 1] * dy) * k; this.cam.t = this.cam.t.map((x, i) => Math.min(i === 2 ? 160 : 130, Math.max(i === 2 ? -10 : -130, x))); this.draw(); }
  zoom(f) { this.goal = null; this.touched = true; this.cam.d = Math.min(1100, Math.max(40, this.cam.d * f)); this.draw(); }
  go(g) { const k = this.cam; this.touched = g !== this.home; this.goal = { t: (g.t || k.t).slice(), yaw: g.yaw === undefined ? k.yaw : g.yaw, pit: g.pit === undefined ? k.pit : g.pit, d: g.d || k.d }; if (this.quiet) { Object.assign(k, this.goal); this.goal = null; } this.draw(); }
  /* Imagen suelta, sin cama ni cubo */
  snap(w, h, cam, type, bed) {
    const s = { fixed: this.fixed, cam: this.cam, bed: this.bed, cube: this.cube, lines: this.lines, clip: this.clip, glow: this.glow, over: this.over, lim: this.lim, r: this.r, shift: this.shift, W: this.c.width, H: this.c.height };
    Object.assign(this, { fixed: [w, h], cam: cam || this.cam, bed: !!bed, cube: false, lines: [], clip: 999, glow: false, over: false, lim: false, r: 1, shift: [0, 0] }); this.c.width = w; this.c.height = h; this.render(); const url = this.c.toDataURL(type || 'image/webp', .86);
    this.c.width = s.W; this.c.height = s.H; delete s.W; delete s.H; Object.assign(this, s); this.render(); return url;
  }
  /* Cámara que encuadra una caja */
  frame(b, as, yaw, pit, k) { const c = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2), r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 || 10; return { t: c, yaw: yaw === undefined ? -.62 : yaw, pit: pit === undefined ? .46 : pit, d: r / Math.sin(as < 1 ? Math.atan(Math.tan(.29) * .86) : .29) * (k || 1) }; }
}
root.View = View; root.V3 = { sub, dot, crs, nrm, add, m4 }; root.display = display;
})(self);

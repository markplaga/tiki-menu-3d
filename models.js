// Original drinks, vessels, garnishes and snacks, built from code. No artwork is copied from the menu.
// Every model stands on y = 0 with y up and faces +z. One unit is one inch on the page.
import * as T from './vendor/three.module.min.js';
const { PI, sin, cos, abs, max, min, hypot, exp } = Math, TAU = PI * 2;
export const smooth = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const noise3 = (x, y, z) => {           // small value noise for organic bumps
  const h = (i, j, k) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = v => v * v * (3 - 2 * v), u = f(x - i), v = f(y - j), w = f(z - k), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(i, j, k), h(i + 1, j, k), u), L(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), L(L(h(i, j, k + 1), h(i + 1, j, k + 1), u), L(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
};
export const C = h => new T.Color(h);
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

// Collects painted parts into one mesh, so a whole garnish is a single draw.
export class Parts {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  add(g, col, m) {
    if (m) { g = g.clone(); g.applyMatrix4(m); }
    const P = g.attributes.position, N = g.attributes.normal, o = this.p.length / 3, k = new T.Color(), fn = typeof col === 'function', base = fn ? null : C(col);
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      const q = fn ? (col(P.getX(i), P.getY(i), P.getZ(i), i, k) || k) : base; this.c.push(q.r, q.g, q.b);
    }
    const I = g.index; if (I) for (let i = 0; i < I.count; i++) this.i.push(I.getX(i) + o); else for (let i = 0; i < P.count; i++) this.i.push(i + o);
    return this;
  }
  geometry() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g;
  }
}

// ---------- vessel shapes: [radius, height] from foot to lip ----------
const SHAPES = {
  hurricane: { out: [[.40, 0], [.40, .03], [.12, .10], [.065, .18], [.075, .27], [.22, .36], [.355, .58], [.375, .80], [.32, 1.12], [.285, 1.35], [.32, 1.62], [.41, 1.92], [.43, 2.0]], floor: .36, drip: .52 },
  coupe: { out: [[.40, 0], [.40, .025], [.10, .07], [.045, .16], [.04, .62], [.07, .74], [.30, .82], [.53, .94], [.63, 1.10], [.66, 1.26]], floor: .80, drip: .84 },
  goblet: { out: [[.36, 0], [.36, .03], [.10, .09], [.06, .2], [.08, .36], [.30, .45], [.48, .64], [.53, .88], [.50, 1.12], [.45, 1.34]], floor: .45, drip: .5 },
  rocks: { out: [[.47, 0], [.50, .04], [.52, .5], [.55, .98]], floor: .12, drip: 0 },
  pint: { out: [[.31, 0], [.33, .04], [.38, .8], [.45, 1.72]], floor: .1, drip: 0 },
  balloon: { out: [[.38, 0], [.38, .025], [.09, .08], [.045, .18], [.045, .48], [.09, .6], [.38, .72], [.56, .98], [.57, 1.22], [.49, 1.52], [.45, 1.64]], floor: .66, drip: .78 },
  bowl: { out: [[.40, 0], [.42, .03], [.66, .18], [.84, .52], [.82, .86], [.64, 1.14], [.60, 1.2], [.68, 1.32]], floor: .1, drip: 0 },
  shell: { out: [[.40, 0], [.40, .03], [.12, .09], [.06, .2], [.07, .44], [.16, .56], [.36, .74], [.55, 1.05], [.63, 1.4], [.68, 1.62]], floor: .62, drip: .7, flute: 11 },
  flute: { out: [[.30, 0], [.30, .02], [.07, .07], [.035, .15], [.04, .5], [.12, .62], [.21, .9], [.235, 1.3], [.20, 1.85]], floor: .6, drip: .66 },
  coral: { out: [[.12, .78], [.36, .84], [.62, 1.02], [.72, 1.3], [.70, 1.55], [.68, 1.7]], floor: .88, drip: .84 },
  mug: { out: [[.37, 0], [.40, .05], [.42, .5], [.41, 1.0], [.44, 1.42], [.45, 1.5]], floor: .1, drip: 0 },
  barrel: { out: [[.34, 0], [.38, .05], [.45, .45], [.45, .95], [.38, 1.36], [.38, 1.42]], floor: .1, drip: 0 },
  pineapple: { out: [[.30, 0], [.36, .04], [.52, .3], [.58, .62], [.55, .95], [.46, 1.2], [.45, 1.26]], floor: .1, drip: 0 },
};
class Curve1 {                          // radius looked up by height
  constructor(pts) {
    const v = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], 0)), false, 'centripetal').getPoints(160); this.path = v;
    this.y0 = v[0].y; this.y1 = v[v.length - 1].y; this.t = new Float32Array(129);
    for (let i = 0, k = 0; i <= 128; i++) { const y = this.y0 + (this.y1 - this.y0) * i / 128; while (k < v.length - 2 && v[k + 1].y < y) k++; const a = v[k], b = v[k + 1], u = b.y > a.y ? min(1, max(0, (y - a.y) / (b.y - a.y))) : 1; this.t[i] = a.x + (b.x - a.x) * u; }
  }
  r(y) { const f = min(127.999, max(0, (y - this.y0) / (this.y1 - this.y0) * 128)), i = f | 0; return this.t[i] + (this.t[i + 1] - this.t[i]) * (f - i); }
}
export function vessel(kind) {
  const S = SHAPES[kind], out = new Curve1(S.out), wall = /mug|barrel|pineapple/.test(kind) ? .07 : .035;
  return { kind, out, wall, floor: S.floor, rim: out.y1, drip: S.drip, flute: S.flute || 0, inner: y => max(.01, out.r(y) - wall) };
}
export function glassGeometry(V, seg = 56) {
  const p = V.out.path, prof = []; for (let i = 0; i < p.length; i += 5) prof.push(new T.Vector2(p[i].x, p[i].y));
  prof.push(new T.Vector2(V.out.r(V.rim) - V.wall * .5, V.rim + .018));
  for (let i = 0; i <= 14; i++) { const y = V.rim - (V.rim - V.floor) * i / 14; prof.push(new T.Vector2(i === 14 ? .001 : V.inner(y), y)); }
  const g = new T.LatheGeometry(prof, seg); if (V.flute) flute(g, V); return g;
}
export const fluteK = (V, th, y) => V.flute ? 1 + .055 * smooth(.55, 1.2, y) * cos(th * V.flute) : 1;
function flute(g, V) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), k = fluteK(V, Math.atan2(z, x), P.getY(i)); P.setX(i, x * k); P.setZ(i, z * k); } g.computeVertexNormals(); }

// ---------- glazed mugs with carved faces of my own ----------
const FACES = {
  // each returns relief (inches, + out) and how much dark glaze pools there, a = angle from the front, v = 0..1 height
  sunny(a, v) {                         // wide grin, sun-ray brow
    const x = a * .42, b = abs(x); let d = 0, k = 0; const dent = (s, w) => { d -= w * s; k = max(k, s); }, bump = (s, w) => { d += w * s; };
    bump(smooth(.05, .0, abs(v - .70 - .10 * cos(b * 9)) - .015) * smooth(.36, .28, b), .05);
    dent(smooth(.012, -.012, hypot((b - .15) * 1.0, (v - .575) * 1.5) - .075), .045); bump(smooth(.01, -.01, hypot(b - .15, (v - .575) * 1.5) - .036), .05);
    bump(smooth(.02, -.03, hypot(x * 1.0, (v - .47) * .9) - .062 - (.6 - v) * .10) * smooth(.36, .42, v), .085);
    const m = hypot(x * .62, (v - .30 - b * b * 1.1) * 1.9) - .135; dent(smooth(.012, -.012, m), .05);
    if (m < -.012) { const t = abs(((x * 11 + 50) % 1) - .5); bump(smooth(.08, .2, t) * smooth(.0, .03, abs(v - .30 - b * b * 1.1) - .006), .042); if (t > .12) k *= .25; }
    dent(smooth(.012, 0, abs(v - .90)), .02); dent(smooth(.012, 0, abs(v - .10)), .02);
    const r = abs((((a + 30) * 3.2) % 1) - .5); if (v > .80 && v < .90) dent(smooth(.1, .04, abs(r - (v - .8) * 4.4)), .022); if (v < .2 && v > .1) dent(smooth(.12, .05, abs(r - .25)), .02);
    if (b > .40) { const s = abs((((a + 30) * 2) % 1) - .5), e = hypot((s - .25) * .55, (v - .5) * .5) - .1; dent(smooth(.014, 0, abs(e)), .024); }
    return [d, k];
  },
  sleepy(a, v) {                        // half-closed eyes, wave mouth, scale bands
    const x = a * .42, b = abs(x); let d = 0, k = 0; const dent = (s, w) => { d -= w * s; k = max(k, s); }, bump = (s, w) => { d += w * s; };
    const e = hypot((b - .155), (v - .60) * 1.45) - .085; bump(smooth(.02, -.03, e), .05); if (v < .60) dent(smooth(.012, -.01, e + .018), .05); dent(smooth(.012, 0, abs(e)), .02);
    bump(smooth(.05, 0, abs(b - .03 - (v - .5) * .16) - .006) * smooth(.40, .46, v) * smooth(.80, .74, v), .055);
    bump(smooth(.02, -.02, hypot(b - .055, (v - .43) * 1.3) - .04), .05);
    const mv = .28 + .022 * sin(x * 24); dent(smooth(.034, .022, abs(v - mv)) * smooth(.30, .26, b), .05); if (abs(v - mv) < .024 && b < .25) { const t = abs(((x * 13 + 50.5) % 1) - .5); bump(smooth(.1, .22, t), .04); if (t > .15) k *= .3; }
    for (const y of [.15, .86]) { const q = ((a * 3.5 + (v > .5 ? .5 : 0)) % 1 + 1) % 1 - .5; dent(smooth(.02, .0, abs(hypot(q * .13, (v - y)) - .05)), .02); }
    dent(smooth(.01, 0, abs(v - .93)), .018); dent(smooth(.01, 0, abs(v - .075)), .018); if (b > .42) dent(smooth(.05, .0, abs((((v * 9 + sin(a * 6) * .5) % 1) + 1) % 1 - .5)) * smooth(.22, .3, v) * smooth(.8, .72, v), .02);
    return [d, k];
  },
  ember(a, v) {                         // round shouting mouth, flame cheeks
    const x = a * .45, b = abs(x); let d = 0, k = 0; const dent = (s, w) => { d -= w * s; k = max(k, s); }, bump = (s, w) => { d += w * s; };
    dent(smooth(.012, -.012, hypot((b - .15) * .9, (v - .66 - b * .25) * 1.7) - .062), .05); bump(smooth(.04, 0, abs(v - .76 - b * .35) - .012) * smooth(.33, .27, b), .05);
    const m = hypot(x * .85, (v - .34) * 1.15) - .115; bump(smooth(.03, 0, abs(m - .02) - .012), .05); dent(smooth(.012, -.012, m), .06); if (m < -.02) for (const s of [-1, 1]) bump(smooth(.012, -.004, abs(v - .34 - s * .085) - .018) * smooth(.09, .07, b), .05);
    bump(smooth(.02, -.02, hypot(x, (v - .53) * .9) - .05), .06);
    if (b > .30) { const f = abs((((a * 2.4 + sin(v * 9) * .18) % 1) + 1) % 1 - .5); dent(smooth(.10, .02, f) * smooth(.12, .3, v) * smooth(.75, .5, v), .03); }
    dent(smooth(.012, 0, abs(v - .91)), .02); dent(smooth(.012, 0, abs(v - .08)), .02); return [d, k];
  },
};
export function mugGeometry(V, face, glaze, dark, lip) {
  const A = 132, Y = 96, p = [], c = [], idx = [], f = FACES[face], g = C(glaze), k = C(dark), L = C(lip || dark), q = new T.Color(), H = V.rim;
  const inner = 12, rows = Y + 1 + inner;
  for (let j = 0; j < rows; j++) for (let i = 0; i <= A; i++) {
    const th = i / A * TAU, a = ((th + PI) % TAU + TAU) % TAU - PI; let r, y, pool = 0;      // a = 0 at +z
    if (j <= Y) { const v = j / Y; y = v * H; r = V.out.r(y); const [d, s] = f(a, v); r += d * smooth(0, .03, v) * smooth(1, .96, v); pool = s; }
    else { const u = (j - Y) / inner; y = u < .15 ? H + .012 : H - (u - .15) / .85 * (H * .7); r = V.out.r(min(y, H)) - (u < .15 ? .03 : V.wall); }
    p.push(sin(th) * r, y, cos(th) * r);
    q.copy(g).lerp(k, Math.pow(pool, .55) * .9); const m = noise3(sin(th) * 4 + 9, y * 5, cos(th) * 4 + 9); q.multiplyScalar(.86 + .28 * m); if (y > H * .955 || j > Y) q.lerp(L, .8); c.push(q.r, q.g, q.b);
    if (j && i) { const n = A + 1, o = j * n + i; idx.push(o - n - 1, o - n, o - 1, o - 1, o - n, o); }
  }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('color', new T.Float32BufferAttribute(c, 3)); G.setIndex(idx); G.computeVertexNormals();
  const N = G.attributes.normal, n = A + 1; for (let j = 0; j < rows; j++) { const a = j * n, b = a + A, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return G;
}
export function pineappleGeometry(V) {
  const A = 120, Y = 80, p = [], c = [], idx = [], H = V.rim, q = new T.Color(), a1 = C('#d98a1e'), a2 = C('#f2b93a'), a3 = C('#6f4312'), inn = 8, rows = Y + 1 + inn;
  for (let j = 0; j < rows; j++) for (let i = 0; i <= A; i++) {
    const th = i / A * TAU; let y, r, e = 0;
    if (j <= Y) { const v = j / Y; y = v * H; r = V.out.r(y); const u = th / TAU * 9, w = v * 5.2, s = abs(((u + w) % 1 + 1) % 1 - .5), t = abs(((u - w) % 1 + 1) % 1 - .5); e = min(1, min(.5 - s, .5 - t) * 5.5); const tip = max(0, 1 - hypot(s, t) * 5); r += (.055 * Math.sqrt(e) - .02 + tip * .05) * smooth(0, .06, v) * smooth(1, .96, v); q.copy(a3).lerp(a1, smooth(0, .5, e)).lerp(a2, smooth(.5, 1, e)); if (tip > .3) q.lerp(a3, .7); }
    else { const u = (j - Y) / inn; y = u < .2 ? H + .01 : H - (u - .2) * .9; r = V.out.r(min(H, y)) - (u < .2 ? .03 : V.wall); q.set('#ffe28a'); }
    p.push(sin(th) * r, y, cos(th) * r); c.push(q.r, q.g, q.b); if (j && i) { const n = A + 1, o = j * n + i; idx.push(o - n - 1, o - n, o - 1, o - 1, o - n, o); }
  }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('color', new T.Float32BufferAttribute(c, 3)); G.setIndex(idx); G.computeVertexNormals(); return G;
}

// ---------- garnishes ----------
const sph = (r, a = 18, b = 12) => new T.SphereGeometry(r, a, b);
function leaf(len, wid, bend, cup = .3) {
  const g = new T.PlaneGeometry(1, 1, 6, 10), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = P.getY(i) + .5, w = wid * Math.pow(sin(PI * min(.98, v * .92 + .06)), .8) * .5, a = v * bend; P.setXYZ(i, u * w, len * (bend ? sin(a) / bend : v), len * (bend ? (1 - cos(a)) / bend : 0) - abs(u) * w * cup); }
  const b = g.clone(); b.index.array.reverse(); g.computeVertexNormals(); b.computeVertexNormals(); const pt = new Parts(); pt.add(g, '#fff'); pt.add(b, '#fff', M(0, 0, -.004)); const o = pt.geometry(); o.deleteAttribute('color'); return o;
}
export const garnish = {
  straw(P, x, z, y0, y1, lean = .18, az = .6, c1 = '#fff4e6', c2 = '#e8336d') {
    const L = (y1 - y0) / cos(lean), g = new T.CylinderGeometry(.034, .034, L, 12, 26, true); g.translate(0, L / 2, 0); const a = C(c1), b = C(c2);
    return P.add(g, (X, Y, Z) => (((Y - y0) * 5 + Math.atan2(Z, X) / TAU) % 1 + 1) % 1 < .5 ? a : b, null, 0) && P;
  },
  strawAt(P, x, y0, z, len, lean, az, c1 = '#fff4e6', c2 = '#e8336d') {
    const g = new T.CylinderGeometry(.034, .034, len, 12, 30, true); g.translate(0, len / 2, 0); const a = C(c1), b = C(c2), pa = g.attributes.position, tag = []; for (let i = 0; i < pa.count; i++) tag.push((((pa.getY(i) * 4.4 + Math.atan2(pa.getZ(i), pa.getX(i)) / TAU) % 1) + 1) % 1 < .5 ? a : b);
    const cap = new T.CylinderGeometry(.026, .026, .004, 12); P.add(cap, '#5a2036', M(x, y0, z, lean * cos(az), 0, -lean * sin(az)).multiply(M(0, len, 0))); return P.add(g, (X, Y, Z, i) => tag[i], M(x, y0, z, lean * cos(az), 0, -lean * sin(az)));
  },
  citrus(P, m, r = .30, rind = '#f08a1c', flesh = '#ffb43c', pith = '#fff0c8') {
    const g = new T.CylinderGeometry(r, r, .05, 40, 1, true); P.add(g, rind, m);
    const R = 10, S = 48, a = C(pith), b = C(flesh), q = new T.Color();
    for (const s of [1, -1]) { const d = new T.RingGeometry(.001, r, S, R); d.rotateX(-PI / 2 * s); d.translate(0, .0255 * s, 0); P.add(d, (X, Y, Z, i, k) => { const p = d.attributes.position, x = p.getX(i), z = p.getZ(i), rr = hypot(x, z) / r, t = abs((((Math.atan2(z, x) / TAU * 9) % 1) + 1) % 1 - .5), pithy = max(smooth(.84, .90, rr), smooth(.40, .48, t) * smooth(.1, .2, rr), smooth(.14, .05, rr)); if (rr > .97) return k.set(rind); return k.copy(b).lerp(a, pithy).multiplyScalar(.92 + .16 * noise3(x * 30, z * 30, 3)); }, m); }
    return P;
  },
  wedge(P, m, s = 1) {                  // pineapple wedge
    const A = 20, B = 12, R0 = .06, R1 = .52, W = .43, H2 = .055, d = C('#8a5a1b'), e = C('#5c7a26'), y1 = C('#ffe270'), y2 = C('#ffbf1f'), pith = C('#fff3b8');
    for (const s2 of [1, -1]) { const g = new T.PlaneGeometry(1, 1, A, B), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const a = p.getX(i) * 2 * W * s2, r = R0 + (R1 - R0) * (p.getY(i) + .5); p.setXYZ(i, cos(a) * r, sin(a) * r, H2 * s2); n.setXYZ(i, 0, 0, s2); } const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]], cr = (p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a)); if (cr * s2 < 0) { I[i + 1] = c; I[i + 2] = b; } }
      P.add(g, (X, Y, Z, i, k) => { const x = p.getX(i), y = p.getY(i), r = hypot(x, y); return k.copy(y1).lerp(y2, .5 + .5 * sin(Math.atan2(y, x) * 46)).lerp(pith, smooth(.16, .08, r) * .8).lerp(d, smooth(.485, .515, r)); }, m.clone().multiply(M(0, 0, 0, 0, 0, 0, s))); }
    const rim = new T.CylinderGeometry(R1, R1, H2 * 2, 40, 4, true, 0, W * 2), rp = rim.attributes.position; rim.rotateX(PI / 2); rim.rotateZ(-PI / 2 + 0); { const t = new T.Vector3(); for (let i = 0; i < rp.count; i++) { t.fromBufferAttribute(rp, i); } } const th0 = Math.atan2(rp.getY(20), rp.getX(20)); rim.rotateZ(-th0); P.add(rim, (X, Y, Z, i, k) => k.copy(d).lerp(e, noise3(rp.getX(i) * 20, rp.getY(i) * 20, rp.getZ(i) * 30)), m.clone().multiply(M(0, 0, 0, 0, 0, 0, s)));
    for (const s2 of [1, -1]) { const g = new T.PlaneGeometry(R1 - R0, H2 * 2); g.rotateX(-PI / 2 * s2); g.translate((R1 + R0) / 2, 0, 0); g.rotateZ(W * s2); P.add(g, '#ffcf3a', m.clone().multiply(M(0, 0, 0, 0, 0, 0, s))); }
    // two fronds
    for (const t of [-.18, .1, .32]) P.add(leaf(.42, .10, .7), '#3f8f3a', m.clone().multiply(M(.49 * cos(t), .49 * sin(t), 0, 0, PI / 2 * .2, -PI / 2 + t, s))); return P;
  },
  crown(P, m, n = 15, len = .85, seed = 3) {
    const r = rng(seed), q = new T.Color(); for (let i = 0; i < n; i++) { const u = i / n, a = i * 2.4, tilt = .10 + u * .55; P.add(leaf(len * (1 - .35 * u) * (.9 + .2 * r()), .17, .5 + .7 * u, .5), (x, y, z, k, c) => c.set('#2f7d3b').lerp(q.set('#8cc152'), smooth(0, .8, y - m.elements[13]) * .7), m.clone().multiply(M(cos(a) * .06 * (1 + u), 0, -sin(a) * .06 * (1 + u), 0, a + PI / 2, 0)).multiply(M(0, 0, 0, tilt, 0, 0))); } return P;
  },
  cherry(P, x, y, z, r = .10) { P.add(sph(r, 20, 14), (X, Y, Z, i, k) => k.set('#c4122f').lerp(C('#5c0415'), smooth(y + r * .2, y - r, Y) * .6), M(x, y, z)); const c = new T.QuadraticBezierCurve3(new T.Vector3(x, y + r * .85, z), new T.Vector3(x + .02, y + r + .16, z), new T.Vector3(x + .13, y + r + .28, z + .03)); return P.add(new T.TubeGeometry(c, 10, .011, 6), '#5d7a2a'); },
  umbrella(P, m, r = .40, c1 = '#ff4f87', c2 = '#ffd23f') {
    const n = 8, q = 4, pts = [], cl = [], a = C(c1), b = C(c2), w = C('#fff8ec'), pos = (i, u) => { const an = i / (n * q) * TAU, s = abs(sin(an * n / 2)); return [cos(an) * r * u * (1 - .04 * s * u), r * .40 * (1 - u ** 1.25) - .055 * r * s * u, sin(an) * r * u * (1 - .04 * s * u)]; };
    for (let i = 0; i < n * q; i++) for (let j = 0; j < 6; j++) { const u = j / 6, v = (j + 1) / 6, A = pos(i, u), B = pos(i + 1, u), D = pos(i, v), E = pos(i + 1, v), k = j === 5 ? w : ((i / q) | 0) % 2 ? a : b; pts.push(...A, ...B, ...D, ...B, ...E, ...D); for (let m = 0; m < 6; m++) cl.push(k); }
    const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); ng.computeVertexNormals(); P.add(ng, (X, Y, Z, i) => cl[i], m); const f = ng.clone(), fp = f.attributes.position; for (let i = 0; i < fp.count; i += 3) { const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i); fp.setXYZ(i, fp.getX(i + 1), fp.getY(i + 1) - .005, fp.getZ(i + 1)); fp.setXYZ(i + 1, x, y - .005, z); } f.computeVertexNormals(); P.add(f, (X, Y, Z, i, k) => k.copy(cl[i]).multiplyScalar(.6), m);
    P.add(new T.CylinderGeometry(.012, .012, 1.25, 6), '#d9b27c', m.clone().multiply(M(0, -.48, 0))); return P.add(sph(.028, 8, 6), '#fff0d0', m.clone().multiply(M(0, r * .42, 0)));
  },
  mint(P, x, y, z, n = 9, s = 1, seed = 5) { const r = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.4, t = .25 + .75 * (i / n); P.add(leaf(.36 * s * (.8 + .3 * r()), .24 * s, .6, .35), (X, Y, Z, k, c) => c.set('#2c9a48').lerp(C('#8fdc6a'), smooth(y, y + .4, Y) * .5 + .15 * r()), M(x, y, z, 0, a, 0).multiply(M(0, 0, .02, t * 1.05, 0, 0))); } return P; },
  hibiscus(P, m, s = 1, c1 = '#ff5fa2', c2 = '#a3125a') {
    for (let i = 0; i < 5; i++) P.add(leaf(.36 * s, .34 * s, 1.0, .12), (X, Y, Z, k, c) => c.set(c2).lerp(C(c1), smooth(.05, .22, hypot(X - m.elements[12], Y - m.elements[13], Z - m.elements[14]) / s)), m.clone().multiply(M(0, 0, 0, 0, i * TAU / 5, 0)).multiply(M(0, .0, .02, .85, 0, 0)));
    P.add(new T.CylinderGeometry(.014 * s, .02 * s, .3 * s, 8), '#ffd75e', m.clone().multiply(M(0, .16 * s, 0, .2, 0, 0))); for (let i = 0; i < 9; i++) P.add(sph(.02 * s, 6, 5), '#ffb300', m.clone().multiply(M(.035 * cos(i * 2.4) * s, (.22 + i * .012) * s, .06 * s + .035 * sin(i * 2.4) * s))); return P;
  },
  ice(P, x, y, z, s, ry = 0, rx = 0) { const g = new T.BoxGeometry(1, 1, 1, 7, 7, 7), p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = v.clone().clampScalar(-.30, .30); v.sub(k).normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(.20).add(k); p.setXYZ(i, v.x, v.y, v.z); } return (P.ice || P).add(g, '#eaf6fb', M(x, y, z, rx, ry, 0, s)); },
};
delete garnish.straw;

// ---------- extras ----------
export function coralStem() {           // a branching stem for the coral goblet
  const P = new Parts(), r = rng(12), q = new T.Color(); P.add(new T.CylinderGeometry(.40, .46, .07, 40), (x, y, z, i, k) => k.set('#ff6b57').multiplyScalar(.85 + .3 * noise3(x * 8, 1, z * 8)), M(0, .035, 0));
  const br = (a, b, R, d) => {
    const mid = a.clone().lerp(b, .5).add(new T.Vector3((r() - .5) * .10, 0, (r() - .5) * .10)), c = new T.QuadraticBezierCurve3(a, mid, b), g = new T.TubeGeometry(c, 12, R, 9), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 10) / 12, o = c.getPoint(u), k = 1 - .35 * u + .25 * (noise3(p.getX(i) * 18, p.getY(i) * 18, p.getZ(i) * 18) - .5); p.setXYZ(i, o.x + (p.getX(i) - o.x) * k, o.y + (p.getY(i) - o.y) * k, o.z + (p.getZ(i) - o.z) * k); } g.computeVertexNormals();
    P.add(g, (x, y, z, i, k) => k.set('#e8402f').lerp(q.set('#ff9a7a'), smooth(.1, .95, y))); P.add(sph(R * .72, 10, 8), '#ffb09a', M(b.x, b.y, b.z));
    if (d) for (let i = 0; i < 2; i++) { const s = c.getPoint(.35 + .4 * r()), a2 = r() * TAU; br(s, s.clone().add(new T.Vector3(cos(a2) * .22, .10 + .14 * r(), sin(a2) * .22)), R * .55, d - 1); }
  };
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; br(new T.Vector3(cos(a) * .15, .04, sin(a) * .15), new T.Vector3(cos(a + .4) * .30, .86, sin(a + .4) * .30), .065, 2); } br(new T.Vector3(0, .04, 0), new T.Vector3(0, .82, 0), .10, 1);
  return P.geometry();
}
export function burger(sauce, opt = {}) {   // separate layers so they can bounce apart
  const layers = [], q = new T.Color(), r = rng(opt.seed || 4), top = (g, col) => { const P = new Parts(); P.add(g, col); return P; };
  const disc = (R, h, bump, freq, sd, rag = 0) => { const g = new T.SphereGeometry(1, 64, 26), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), e = Math.pow(hypot(x, z), .55), k = e * (1 + rag * (noise3(cos(a) * 3 + sd, sin(a) * 3 + sd, 1) - .5) * 2) * (1 + bump * (noise3(x * freq + sd, y * freq, z * freq) - .5)); p.setXYZ(i, cos(a) * R * k, Math.sign(y) * Math.pow(abs(y), .6) * h * (1 + bump * 1.4 * (noise3(x * freq + sd, 5, z * freq) - .5)), sin(a) * R * k); } g.computeVertexNormals(); return g; };
  let L = top(disc(.62, .13, .02, 3, 1), (x, y, z, i, k) => k.set('#e09a45').lerp(q.set('#ffe0a6'), smooth(.02, .12, y))); layers.push({ y: .13, P: L });
  L = new Parts(); if (opt.cheese) { for (let j = 0; j < 3; j++) L.add(disc(.64, .035, .10, 5, j * 7 + 3, .12), (x, y, z, i, k) => k.set('#d9687a').lerp(q.set('#8f2f3f'), noise3(x * 6, j, z * 6) * .7), M(0, j * .075 - .06, 0, 0, j, 0)); } else L.add(disc(.68, .13, .5, 11, 9, .22), (x, y, z, i, k) => k.set('#a4531a').lerp(q.set('#e39a3c'), noise3(x * 13, y * 13, z * 13))); layers.push({ y: .37, P: L });
  L = new Parts(); const g = new T.CylinderGeometry(.60, .60, .06, 72, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rr = hypot(x, z), a = Math.atan2(z, x), dr = max(0, sin(a * 5 + 1) * .6 + sin(a * 8 + 2) * .5); if (rr > .3) { p.setY(i, p.getY(i) - dr * .15 * smooth(.45, .6, rr) * (p.getY(i) < .02 ? 1 : .35)); const k = 1 + .10 * smooth(.45, .6, rr); p.setX(i, x * k); p.setZ(i, z * k); } } g.computeVertexNormals(); L.add(g, sauce); layers.push({ y: .52, P: L, sauce: true });
  L = new Parts(); for (let i = 0; i < 5; i++) { const a = i * 1.35 + .5, d = new T.CylinderGeometry(.20, .20, .045, 26, 1), dp = d.attributes.position; for (let j = 0; j < dp.count; j++) { const an = Math.atan2(dp.getZ(j), dp.getX(j)), k = 1 + .04 * cos(an * 12); if (hypot(dp.getX(j), dp.getZ(j)) > .1) { dp.setX(j, dp.getX(j) * k); dp.setZ(j, dp.getZ(j) * k); } } const m = M(cos(a) * .40, .01 * i, sin(a) * .40, .10 * sin(a), 0, -.1 * cos(a)); L.add(d, (x, y, z, j, k) => (hypot(dp.getX(j), dp.getZ(j)) > .17 ? k.set('#3f7a24') : k.set('#a9cf4c')), m); }
  if (opt.cheese) { const c = new T.BoxGeometry(1.08, .03, 1.08, 14, 1, 14), cp = c.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i), o = max(0, hypot(x, z) - .56); cp.setY(i, cp.getY(i) - o * .8); } c.computeVertexNormals(); L.add(c, '#ffb52e', M(0, -.03, 0, 0, .5, 0)); } layers.push({ y: .58, P: L });
  L = new Parts(); const b = new T.SphereGeometry(.66, 48, 26, 0, TAU, 0, PI * .56), bp = b.attributes.position; for (let i = 0; i < bp.count; i++) { let y = bp.getY(i); bp.setY(i, y * .74); } b.computeVertexNormals(); L.add(b, (x, y, z, i, k) => k.set('#f0b465').lerp(q.set('#b9641f'), smooth(.02, .44, y)).multiplyScalar(.93 + .14 * noise3(x * 7, y * 7, z * 7))); L.add(new T.CircleGeometry(.65, 40), '#ffe6b5', M(0, -.10, 0, PI / 2)); for (let i = 0; i < 46; i++) { const a = r() * TAU, e = Math.sqrt(r()) * 1.0, x = sin(e) * cos(a), z = sin(e) * sin(a), y = cos(e); L.add(sph(.028, 7, 5), '#fff3d6', M(x * .665, y * .665 * .74, z * .665, e * sin(a), 0, -e * cos(a), 1.5, .6, .9)); } layers.push({ y: .72, P: L });
  return layers.map(l => ({ y: l.y, sauce: l.sauce, geo: l.P.geometry() }));
}
export function chiliDog(len = 3.6) {
  const P = new Parts(), q = new T.Color(), cap = (r, l, a = 10, b = 26) => { const g = new T.CapsuleGeometry(r, l, a, b, ); g.rotateZ(PI / 2); return g; };
  const bend = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + .025 * p.getX(i) * p.getX(i)); g.computeVertexNormals(); return g; };
  for (const s of [-1, 1]) { let g = cap(.24, len * .86); g.scale(1, 1.05, 1); P.add(bend(g), (x, y, z, i, k) => k.set('#ffe3ab').lerp(q.set('#c67a2c'), smooth(.0, .22, abs(z) - .10) * .8 + .15 * noise3(x * 4, y * 6, z * 6)), M(0, s > 0 ? .17 : .25, s * .26, s * .35, 0, 0)); }
  P.add(bend(cap(.21, len)), (x, y, z, i, k) => k.set('#b23a26').lerp(q.set('#6d1a12'), noise3(x * 7, y * 9, z * 9) * .6), M(0, .42, 0));
  const r = rng(8); for (let i = 0; i < 170; i++) { const x = (r() - .5) * len * .98, z = (r() - .5) * .40; P.add(new T.IcosahedronGeometry(.035 + .035 * r(), 1), r() < .25 ? '#f2c53d' : r() < .5 ? '#5a1c10' : '#7d2a16', M(x, 0.60 - z * z * 2.2 + .025 * x * x, z, r() * 3, r() * 3, 0, 1.2, .8, 1)); }
  const pts = []; for (let i = 0; i <= 90; i++) { const x = (i / 90 - .5) * len * .94; pts.push(new T.Vector3(x, 0.70 + .025 * x * x, .11 * sin(i * .75))); } P.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 260, .032, 8), '#ffd21f'); return P.geometry();
}
export function curlyFry(seed) {
  const r = rng(seed), n = 2.2 + r() * 1.6, R = .17 + .07 * r(), pts = []; for (let i = 0; i <= 60; i++) { const u = i / 60, a = u * n * TAU; pts.push(new T.Vector3(cos(a) * R * (1 - .25 * u), u * (1.0 + .4 * r() * 0 + .2), sin(a) * R * (1 - .25 * u))); }
  const c = new T.CatmullRomCurve3(pts), S = 150, g = new T.TubeGeometry(c, S, .062, 8), P = new Parts(), q = new T.Color(); return P.add(g, (x, y, z, i, k) => k.set('#f3b03c').lerp(q.set('#b8621a'), smooth(.45, .8, noise3(x * 9 + seed, y * 9, z * 9)))).geometry();
}
export function fish(c1, c2, s = 1) {   // a plain little fish, nose along +x
  const P = new Parts(), g = new T.SphereGeometry(.13, 22, 16), p = g.attributes.position, q = new T.Color(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = smooth(-.13, .05, x); p.setX(i, x * 1.5); p.setY(i, p.getY(i) * (.35 + .75 * t)); p.setZ(i, p.getZ(i) * (.18 + .42 * t)); } g.computeVertexNormals();
  P.add(g, (x, y, z, i, k) => (abs(x - .06) < .022 || abs(x + .05) < .02) ? k.set('#fff') : k.set(c1).lerp(q.set(c2), smooth(.03, -.08, y)));
  P.add(leaf(.17, .19, .2, .1), c2, M(-.15, 0, 0, 0, PI / 2, PI / 2)); P.add(leaf(.11, .13, .2, .1), c2, M(-.02, .09, 0, 0, PI / 2, .5)); for (const s2 of [-1, 1]) { P.add(sph(.022, 8, 6), '#fff', M(.135, .025, .045 * s2)); P.add(sph(.013, 8, 6), '#111', M(.147, .026, .058 * s2)); }
  const o = P.geometry(); o.scale(s, s, s); return o;
}
export function shark() {               // rounded toy shark, nose along +x
  const P = new Parts(), q = new T.Color(), g = new T.SphereGeometry(1, 40, 26); g.rotateZ(-PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), u = (x + 1) / 2, k = Math.pow(sin(PI * Math.pow(u, .62)), .75), r = hypot(p.getY(i), p.getZ(i)) || 1; p.setXYZ(i, x * .78, p.getY(i) / r * .20 * k * (r > .001 ? 1 : 0), p.getZ(i) / r * .17 * k); } g.computeVertexNormals();
  P.add(g, (x, y, z, i, k) => k.set('#4c86a8').lerp(q.set('#f4f7f5'), smooth(-.0, -.05, y)));
  const fin = (a, m) => { const s = new T.Shape(); s.moveTo(-a * .62, 0); s.quadraticCurveTo(-a * .1, a * .55, -a * .72, a * 1.05); s.quadraticCurveTo(a * .25, a * .7, a * .55, 0); const f = new T.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelSize: .012, bevelThickness: .016, bevelSegments: 3, curveSegments: 12 }); f.translate(0, 0, -.006); P.add(f, '#3d7394', m); };
  fin(.27, M(.02, .17, 0)); fin(.22, M(.18, -.06, .13, 2.0, 0, 0)); fin(.22, M(.18, -.06, -.13, -2.0, 0, 0)); fin(.24, M(-.70, .0, 0, 0, 0, .55)); fin(.18, M(-.70, 0, 0, PI, 0, -.4)); fin(.10, M(-.42, .11, 0));
  for (const s of [-1, 1]) { P.add(sph(.030, 10, 8), '#fff', M(.50, .055, .105 * s)); P.add(sph(.020, 10, 8), '#0b1c26', M(.512, .06, .122 * s)); for (let i = 0; i < 3; i++) P.add(new T.BoxGeometry(.010, .09, .012), '#2f5c78', M(.27 - i * .05, .0, .160 * s - s * i * .003)); }
  return P.geometry();
}
export function scallop(col = '#ffd9c7', s = .3) {
  const g = new T.CircleGeometry(1, 60, 0, PI); const P = new Parts(), A = 60, R = 10, p = [], idx = [], c = [], a1 = C(col), a2 = C('#ff8f7a'), k = new T.Color();
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const a = (i / A - .5) * 2.5, u = j / R, rib = abs(sin(a * 7)), r = u * (1 + .05 * rib); p.push(sin(a) * r * s, cos(a) * r * s, (sin(u * 2.4) * .28 + rib * .06 * u) * s); k.copy(a2).lerp(a1, .25 + .75 * rib * smooth(0, .4, u)); c.push(k.r, k.g, k.b); if (i && j) { const n = A + 1, o = j * n + i; idx.push(o - 1, o - n, o - n - 1, o - 1, o, o - n); } }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setIndex(idx); G.computeVertexNormals(); const cc = i => k.fromArray(c, i * 3); P.add(G, (x, y, z, i) => cc(i)); const B = G.clone(); B.index.array.reverse(); B.computeVertexNormals(); P.add(B, (x, y, z, i) => cc(i).multiplyScalar(.8), M(0, 0, -.006)); return P.geometry();
}
export { M as mat, sph, leaf };

// The living menu: scene layout, liquids that slosh and spill, puddles, sparkles.
import * as T from './vendor/three.module.min.js';
import * as S from './shaders.js';
import { vessel, glassGeometry, fluteK, mugGeometry, pineappleGeometry, garnish as G, Parts, mat, smooth, rng, coralStem, burger, chiliDog, curlyFry, fish, shark, scallop, sph, C } from './models.js';
const { PI, sin, cos, abs, max, min, hypot, exp, sqrt } = Math, TAU = PI * 2;
const clamp = (x, a, b) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const at = (px, py) => [(px - 850) / 100, (550 - py) / 100];      // straightened-menu pixels to inches

// ---------- what goes where ----------
const FROZEN = { slush: 1, op: 1, visc: 2.2 };
export const LAYOUT = [
  { name: 'Cocktails', drinks: [
    { n: 'Mai Tai', p: at(395, 212), v: 'goblet', s: 1.12, top: '#ffb32e', low: '#f26a12', op: .80, fill: .93, g: P => { G.mint(P, -.18, 1.24, -.1, 9, 1.15); G.hibiscus(P, mat(.24, 1.36, .10, .75, 0, -.45), 1.0); G.strawAt(P, .05, .7, -.12, 1.25, .16, 2.6); G.ice(P, .12, 1.18, .16, .30, .4, .2); G.ice(P, -.16, 1.16, .20, .27, 1.1, .1); } },
    { n: 'Singapore Sling', p: at(570, 438), v: 'mug', s: 1.0, mug: ['sunny', '#e2362f', '#4a0710', '#ff7b5c'], top: '#ff8fa8', low: '#e8425e', op: .96, foam: .5, foamC: '#ffe3e6', fill: .95, g: P => { G.umbrella(P, mat(.20, 1.92, -.08, .30, 0, -.45), .40, '#2f8fe0', '#ffd23f'); G.strawAt(P, -.12, .9, -.08, 1.3, .2, 3.6, '#fff4e6', '#2f8fe0'); G.cherry(P, -.08, 1.48, .20); G.citrus(P, mat(.36, 1.52, .16, PI / 2, 0, .35), .24); } },
    { n: 'Island Heatwave', p: at(172, 602), v: 'barrel', s: 1.06, mug: ['ember', '#a2542a', '#2b0d05', '#d98a45'], top: '#ff9d2e', low: '#d8481a', op: .95, foam: .15, fill: .94, flame: [.42, .95, 1.36], g: P => { G.citrus(P, mat(0, 1.40, .02, .1, 0, .08), .26, '#6fae2f', '#c9e36a', '#f4ffd8'); } },
    { n: 'Atlantic Alliance', p: at(307, 890), v: 'rocks', s: 1.05, top: '#e9a53a', low: '#b9601a', op: .78, fill: .80, g: P => { G.ice(P, .02, .60, .02, .52, .5, .1); P.add(new T.CylinderGeometry(.045, .045, 1.15, 12), '#8a4a22', mat(-.22, .80, -.10, -.12, 0, .38)); G.citrus(P, mat(.34, .98, .12, PI / 2, .2, .30), .26); } },
    { n: 'Piña Colada', p: at(987, 500), v: 'hurricane', s: .98, top: '#fffdf4', low: '#fff1d2', ...FROZEN, foam: .3, fill: .985, dome: .14, g: P => { G.wedge(P, mat(.40, 2.02, .02, 0, -.2, .55), .92); G.cherry(P, -.02, 2.20, .05); G.strawAt(P, -.16, 1.3, -.05, 1.35, .16, 3.4); } },
    { n: 'Pickle Painkiller', p: at(660, 660), v: 'hurricane', s: 1.05, top: '#8fd64a', low: '#2f9a35', ...FROZEN, fill: .985, dome: .13, g: P => { G.wedge(P, mat(.40, 2.02, .02, 0, -.2, .55), .92); G.cherry(P, -.08, 2.18, .08); G.strawAt(P, -.14, 1.3, -.08, 1.35, .14, 3.4, '#fff', '#f59a1d'); } },
    { n: 'Hurricane', p: at(828, 842), v: 'hurricane', s: 1.0, top: '#ffb13b', low: '#ff5a1f', ...FROZEN, fill: .985, dome: .13, g: P => { G.citrus(P, mat(-.36, 2.08, .05, PI / 2, .1, -.3), .28); G.umbrella(P, mat(.24, 2.52, -.05, .28, 0, -.42), .40, '#ffb52b', '#ff4f87'); G.cherry(P, .02, 2.18, .12); } },
    { n: 'Espresso Tikitini', p: at(1232, 200), v: 'coupe', s: .92, top: '#5a2f18', low: '#2a120a', op: .97, foam: 1.0, foamC: '#d9ab74', fill: .93, g: P => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5, m = mat(.12 * cos(a), 1.235, .12 * sin(a), 0, -a, 0, 1.45, .7, 1); P.add(sph(.065, 14, 10), (x, y, z, k, c) => c.set('#3b1a0c'), m); P.add(sph(.02, 8, 6), '#160803', mat(.12 * cos(a), 1.274, .12 * sin(a), 0, -a, 0, 3.6, .5, .5)); } } },
    { n: 'Jungle Bird', p: at(1412, 268), v: 'pineapple', s: 1.12, top: '#ff7a4a', low: '#d92d2a', op: .95, foam: .75, foamC: '#ffd9b0', fill: .95, g: P => { G.crown(P, mat(-.16, 1.02, -.26, -.22, 0, .16), 17, 1.15); G.strawAt(P, .18, .8, .0, 1.15, .22, 1.5); } },
    { n: 'Zombie', p: at(1597, 520), v: 'mug', s: 1.10, mug: ['sleepy', '#1f7fc0', '#06223f', '#6fc6e8'], top: '#b7e05a', low: '#5aa52a', op: .94, foam: .35, foamC: '#eaffc9', fill: .95, smoke: [1.5, 1.25, 1.42], g: P => { G.mint(P, -.16, 1.42, -.14, 9, 1.2, 9); G.strawAt(P, .14, .9, -.10, 1.3, .22, 1.9, '#fff', '#e8336d'); P.add(new T.CylinderGeometry(.045, .045, .9, 12), '#8a4a22', mat(-.02, 1.52, -.22, -.16, 0, .22)); } },
    { n: 'Marys Mango Mutiny Michelada', p: at(1527, 705), v: 'pint', s: 1.0, top: '#ff7a34', low: '#c81f1a', op: .93, foam: .35, foamC: '#ffd0a8', fizz: .5, fill: .95, salt: 1, g: P => { G.citrus(P, mat(.42, 1.76, .10, PI / 2, .2, .2), .25, '#6fae2f', '#c9e36a', '#f4ffd8'); P.add(new T.CylinderGeometry(.075, .055, 1.7, 9), (x, y, z, i, k) => k.set('#7fbf3f').lerp(C('#e4f3b0'), .4 + .4 * sin(i * 2.1)), mat(-.14, 1.55, -.10, -.10, 0, .16)); G.mint(P, -.27, 2.30, -.18, 7, 1.0, 21); } },
    { n: 'Saturn', p: at(1105, 938), v: 'coupe', s: 1.18, top: '#ffd45a', low: '#ff9d1f', op: .72, fill: .94, ring: 1, g: P => { G.hibiscus(P, mat(.42, 1.30, .02, .5, 0, -.75), .72, '#c77dff', '#5b1f9c'); G.cherry(P, -.12, 1.24, .05); } },
    { n: 'Blue Hawaiian', p: at(1588, 922), v: 'hurricane', s: 1.06, top: '#5fe0ff', low: '#0a62d8', op: .76, foam: .25, foamC: '#e8fbff', fizz: .3, fill: .97, g: P => { G.umbrella(P, mat(-.16, 2.46, -.08, .30, 0, .42), .42, '#ff4f87', '#fff0d0'); G.wedge(P, mat(.40, 2.02, .02, 0, -.2, .50), .85); G.cherry(P, .06, 2.02, .16); G.ice(P, -.10, 1.90, .16, .30, .6, .3); } },
  ],
  shark: [...at(100, 158), .82],
  glitter: [
    { p: at(862, 122), h: [2.45, .72], k: 1, r: .3, a: '#ff5fa8', b: '#ffd86b', d: 1.0, st: 26 },
    { p: at(853, 540), h: [2.42, 3.22], k: 2, r: 1.25, a: '#6fd2ff', b: '#ffffff', d: 1, st: 22 },
    ...[[215, 230, .64, .41], [1498, 272, .62, .41], [716, 362, .48, .33], [213, 743, .62, .40], [737, 848, .47, .33], [1295, 927, .64, .42]].map(q => ({ p: at(q[0], q[1]), h: [q[2], q[3]], k: 0, r: 0, a: '#ffe25a', b: '#ff9ad5', d: 1.1, st: 9 })),
    { p: at(1367, 686), h: [.95, .16], k: 1, r: .1, a: '#ffd34d', b: '#fff2b0', d: 1.1, st: 8 }, { p: at(1530, 1010), h: [1.05, .42], k: 1, r: .15, a: '#ff6fb5', b: '#ffc25a', d: .9, st: 9 }] },
  { name: 'Snacks and brunch', drinks: [
    { n: 'Ocean Life', p: at(1600, 396), v: 'bowl', s: 1.02, top: '#5fe3e6', low: '#0b6fc4', op: .50, foam: .12, foamC: '#e8fbff', fizz: .5, fill: .93, fish: 1, g: P => { G.umbrella(P, mat(-.34, 1.82, -.20, .30, 0, .45), .42, '#ff7a3c', '#ffe26a'); G.strawAt(P, .26, .6, -.18, 1.45, .22, 1.6, '#fff', '#0b6fc4'); G.citrus(P, mat(.62, 1.30, .20, PI / 2, .2, -.1), .28, '#6fae2f', '#c9e36a', '#f4ffd8'); G.ice(P, -.10, 1.20, .22, .32, .5, .2); } },
    { n: 'Siren Song', p: at(1125, 618), v: 'shell', s: 1.28, top: '#ff9db0', low: '#ff4d62', op: .80, foam: .30, foamC: '#fff0ee', fizz: .8, fill: .95, g: P => { P.add(scallop('#ffe6d6', .36), (x, y, z, i, k) => k.set('#ff9f8f').lerp(C('#fff2e8'), smooth(1.62, 1.95, y) * .8 + .2 * sin(i * .9) ** 2), mat(.42, 1.60, .16, -.15, .3, -.25)); for (const [x, z] of [[-.16, .12], [.02, .26], [-.30, -.06]]) P.add(sph(.06, 14, 10), '#fff6ef', mat(x, 1.58, z)); } },
    { n: 'Seahorse Spritz', p: at(1572, 712), v: 'balloon', s: 1.0, top: '#ffb06a', low: '#ff4a55', op: .66, foam: .22, foamC: '#fff3ea', fizz: 1.0, fill: .90, g: P => { G.ice(P, .14, 1.46, .12, .32, .4, .3); G.ice(P, -.18, 1.44, -.02, .30, 1.2, .1); G.ice(P, .02, 1.42, -.24, .30, .8, .2); G.citrus(P, mat(-.36, 1.68, .10, PI / 2, -.1, -.2), .30); G.mint(P, .20, 1.52, -.22, 7, 1.0, 31); G.strawAt(P, .10, .9, -.10, 1.35, .2, 1.4); } },
    { n: 'Coral Kiss', p: at(1125, 990), v: 'coral', s: 1.36, coral: 1, top: '#ff9a6a', low: '#ff3f56', op: .82, foam: .16, foamC: '#ffeade', fizz: .5, fill: .94, boba: 1, g: P => { G.hibiscus(P, mat(.52, 1.74, .12, .6, 0, -.6), 1.0, '#ff7a5c', '#c0143c'); G.strawAt(P, -.22, 1.1, -.12, 1.3, .22, 3.8, '#fff', '#ff4f6e'); } },
  ],
  burgers: [{ n: 'Volcano Chick', p: at(188, 408), s: .82, sauce: '#e81c00', flame: 1 }, { n: 'Spam & Cheese', p: at(862, 408), s: .74, sauce: '#ff9cc0', cheese: 1, seed: 6 }],
  dog: [...at(740, 222), .98], fries: [[322, 748], [368, 706], [402, 752], [690, 706], [738, 748], [784, 706], [818, 752]],
  bubbles: { p: at(1576, 480), h: [.62, .62] },
  glitter: [
    { p: at(565, 62), h: [3.35, .36], k: 1, r: .2, a: '#ff5fa8', b: '#ffd86b', d: 1, st: 20 }, { p: at(1382, 122), h: [2.72, .95], k: 2, r: .08, a: '#7fd8ff', b: '#ffffff', d: 1, st: 18 },
    { p: at(1380, 66), h: [2.55, .27], k: 1, r: .1, a: '#ff6fb5', b: '#ffe28a', d: .9, st: 12 }, { p: at(517, 294), h: [2.05, .25], k: 1, r: .1, a: '#6fc4ff', b: '#ffffff', d: .8, st: 10 },
    { p: at(1576, 480), h: [.72, .75], k: 2, r: .3, a: '#ffd6f0', b: '#ffffff', d: 1, st: 10 }, { p: at(1437, 874), h: [1.75, .17], k: 1, r: .15, a: '#ffd34d', b: '#fff6c8', d: 1.2, st: 14 },
    { p: at(800, 566), h: [.30, .14], k: 1, r: .04, a: '#9dff8a', b: '#ffffff', d: 1.2, st: 6 }, { p: at(450, 836), h: [3.4, .24], k: 1, r: .1, a: '#ff86c0', b: '#ffe28a', d: .8, st: 12 }] },
];

// ---------- liquid ----------
const NT = 44, NB = 12, NS = 7;
class Liquid {
  constructor(d, V, mat3) {
    this.V = V; this.d = d; this.L = V.floor + (V.rim - V.floor) * d.fill; this.dome = d.dome || 0; this.visc = d.visc || 1; this.min = /mug|barrel|pineapple/.test(V.kind) ? V.rim * .72 : V.floor;
    this.tx = this.tz = this.vx = this.vz = 0; this.agit = 0; this.ph = Math.random() * 9;
    const nv = (NB + 1 + NS + 1) * (NT + 1), g = this.geo = new T.BufferGeometry(), idx = [], w = NT + 1;
    this.P = new Float32Array(nv * 3); this.N = new Float32Array(nv * 3); this.X = new Float32Array(nv * 4);
    for (let j = 0; j < NB; j++) for (let i = 0; i < NT; i++) { const o = j * w + i; idx.push(o, o + w, o + 1, o + 1, o + w, o + w + 1); }
    for (let j = 0; j < NS; j++) for (let i = 0; i < NT; i++) { const o = (NB + 1 + j) * w + i; idx.push(o, o + w, o + 1, o + 1, o + w, o + w + 1); }
    for (const [n, a, s] of [['position', this.P, 3], ['normal', this.N, 3], ['aX', this.X, 4]]) { const b = new T.BufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); }
    g.setIndex(idx); g.boundingSphere = new T.Sphere(new T.Vector3(0, V.rim / 2, 0), V.rim * 1.2); this.mesh = new T.Mesh(g, mat3); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.update(0, 0);
  }
  kick(x, z) { this.vx += x; this.vz += z; this.agit = min(1.4, this.agit + hypot(x, z) * .07); }
  step(dt) {                            // damped pendulum in two directions
    const w2 = 62 / this.visc, c = 1.25 * this.visc, n = max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let k = 0; k < n; k++) { this.vx += (-w2 * this.tx - c * this.vx) * h; this.vz += (-w2 * this.tz - c * this.vz) * h; this.tx += this.vx * h; this.tz += this.vz * h; }
    const m = hypot(this.tx, this.tz), lim = .95; if (m > lim) { this.tx *= lim / m; this.tz *= lim / m; } this.agit *= exp(-dt * .9);
  }
  height(x, z, r, R, t) { const k = this.agit * .035 / this.visc, u = r / R; return this.L + this.tx * x + this.tz * z + k * (sin(9 * u - t * 13 + this.ph) + .8 * u * u * cos(2 * Math.atan2(z, x) + t * 6.5)) + this.dome * (1 - u * u) * (1 + .12 * sin(5 * Math.atan2(z, x) + u * 7)); }
  update(t) {
    const { V, P, N, X } = this, w = NT + 1, rim = V.rim + .045, ag = min(1, this.agit); let o = 0; this.over = 0; this.overA = 0;
    const top = this.top || (this.top = new Float32Array(w)), bot = this.min;
    for (let i = 0; i <= NT; i++) { const a = i / NT * TAU, R = V.inner(this.L), raw = this.height(cos(a) * R, sin(a) * R, R, R, t); if (raw - rim > this.over) { this.over = raw - rim; this.overA = a; } top[i] = clamp(raw, bot + .04, rim); }
    for (let j = 0; j <= NB; j++) { const u = j / NB; for (let i = 0; i <= NT; i++, o++) { const a = i / NT * TAU, y = bot + (top[i] - bot) * u, k = fluteK(V, a, y), yy = min(y, V.rim), R = max(.004, (V.inner(yy) - .006) * k + (y > V.rim ? .03 : 0)), e = .03, sl = (V.inner(min(yy + e, V.rim)) - V.inner(yy - e)) / (2 * e), l = 1 / hypot(1, sl);
      P[o * 3] = cos(a) * R; P[o * 3 + 1] = y; P[o * 3 + 2] = sin(a) * R; N[o * 3] = cos(a) * l; N[o * 3 + 1] = -sl * l; N[o * 3 + 2] = sin(a) * l; X[o * 4] = 0; X[o * 4 + 1] = 0; X[o * 4 + 2] = u; X[o * 4 + 3] = ag; } }
    for (let j = 0; j <= NS; j++) { const u = 1 - j / NS; for (let i = 0; i <= NT; i++, o++) { const a = i / NT * TAU, y0 = top[i], k = fluteK(V, a, y0), R = max(.004, (V.inner(min(y0, V.rim)) - .006) * k + (y0 > V.rim ? .03 : 0)), r = u * R, x = cos(a) * r, z = sin(a) * r; let y = this.height(x, z, r, R, t), dx = this.tx, dz = this.tz;
      y = lerp(clamp(y, bot + .02, rim + .10), y0, smooth(.72, 1, u)); if (this.dome) { const q = -2 * this.dome * u / R; dx += q * cos(a); dz += q * sin(a); } const kk = this.agit * .035 / this.visc * 9 / R * cos(9 * u - t * 13 + this.ph); dx += kk * cos(a); dz += kk * sin(a); const l = 1 / hypot(dx, 1, dz);
      P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = z; N[o * 3] = -dx * l; N[o * 3 + 1] = l; N[o * 3 + 2] = -dz * l; X[o * 4] = 1; X[o * 4 + 1] = 1 - u; X[o * 4 + 2] = 1; X[o * 4 + 3] = ag; } }
    for (const n in this.geo.attributes) this.geo.attributes[n].needsUpdate = true;
  }
}

// A sheet of drink that tips over the lip and runs down the outside.
const RL = 26, RK = 8;
class Runner {
  constructor(d, V, material) {
    this.V = V; this.on = false; const w = RK + 1, nv = (RL + 1) * w, idx = []; this.P = new Float32Array(nv * 3); this.N = new Float32Array(nv * 3); this.X = new Float32Array(nv * 4).fill(0);
    for (let i = 0; i < nv; i++) this.X[i * 4 + 2] = .8;
    for (let j = 0; j < RL; j++) for (let i = 0; i < RK; i++) { const o = j * w + i; idx.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); }
    const g = this.geo = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.P, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(this.N, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aX', new T.BufferAttribute(this.X, 4)); g.setIndex(idx);
    this.mesh = new T.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 34; this.mesh.castShadow = true;
    // path over the lip: inside, crest, then down the outer wall
    const y = V.rim, ri = V.inner(y), ro = V.out.r(y), p = [[ri * .72, y - .02], [ri * .93, y + .015], [(ri + ro) / 2, y + .045], [ro + .012, y + .018]]; const end = V.drip; for (let q = y - .06; q > end; q -= .05) p.push([V.out.r(q) + .004, q]); p.push([V.out.r(max(end, 0)) + .004, max(end, .005)]);
    this.len = [0]; for (let i = 1; i < p.length; i++) this.len.push(this.len[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.path = p; this.total = this.len[p.length - 1];
  }
  at(s) { s = clamp(s, 0, this.total - 1e-4); let i = 1; while (this.len[i] < s) i++; const a = this.path[i - 1], b = this.path[i], u = (s - this.len[i - 1]) / (this.len[i] - this.len[i - 1]), dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1; return [a[0] + dx * u, a[1] + dy * u, dy / l * -1 * -1, dx / l]; }
  start(a, power) { this.on = true; this.a = a; this.pw = clamp(power, .5, 1.4); this.h = .05; this.t = 0; this.tl = 0; this.age = 0; this.v = .6; this.w = .075 + .085 * this.pw; this.wob = Math.random() * 9; this.mesh.visible = true; this.drip = 0; }
  step(dt, visc) {
    if (!this.on) return 0; this.age += dt; this.v = min(3.2 / visc, this.v + 5 * dt / visc); this.h = min(this.total, this.h + this.v * dt); const hold = .55 + .5 * this.pw; if (this.age > hold) this.tl = min(this.total, this.tl + (.4 + (this.age - hold) * 2.2) / visc * dt);
    if (this.tl >= this.total - .06) { this.on = false; this.mesh.visible = false; return 0; }
    const { P, N, V } = this, w = RK + 1; let o = 0;
    for (let j = 0; j <= RL; j++) { const u = 1 - (1 - j / RL) ** 1.9, s = lerp(this.tl, this.h, u), [r, y] = this.at(s), [r2, y2] = this.at(s + .02), dr = r2 - r, dy = y2 - y, l = hypot(dr, dy) || 1, nr = -dy / l, ny = dr / l;
      const hd = clamp((1 - u) * (this.h - this.tl) / (this.w * 1.15), 0, 1), head = hd * (2 - hd), thin = (1 - .45 * smooth(.2, 1.3, s)) * (1 + 1.5 * smooth(.34, .0, s)) * (1 + .25 * smooth(.30, .05, this.h - s)), wd = this.w * thin * sqrt(head) * smooth(-.02, .22, u + (this.tl <= 0 ? 1 : 0)) * (1 + .12 * sin(s * 9 + this.wob)), ca = this.a + .10 * sin(s * 3.1 + this.wob) * smooth(.2, 1, s), th = (.030 + .035 * (1 - head) + .03 * smooth(.25, 0, abs(this.h - s - .08)) + .02 * this.pw) * (.5 + .5 * head);
      for (let i = 0; i <= RK; i++, o++) { const v = i / RK * 2 - 1, a = ca + v * wd / max(.18, r), e = sqrt(max(0, 1 - v * v)), k = fluteK(V, a, y), R = r * k + nr * th * e, yy = y + ny * th * e, ca2 = cos(a), sa = sin(a); P[o * 3] = ca2 * R; P[o * 3 + 1] = yy; P[o * 3 + 2] = sa * R; const tn = v * .95, nn = sqrt(max(.05, 1 - tn * tn)); N[o * 3] = ca2 * nr * nn - sa * tn; N[o * 3 + 1] = ny * nn; N[o * 3 + 2] = sa * nr * nn + ca2 * tn; } }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true; return this.h >= this.total - .01 ? (1 - this.tl / this.total) * this.pw : 0;
  }
  tip(out) { const [r, y] = this.at(this.total); return out.set(cos(this.a) * r, y, sin(this.a) * r); }
}

const col3 = (h) => { const c = new T.Color(); c.setStyle ? c.setStyle(h, T.LinearSRGBColorSpace) : c.set(h); return c; };   // keep display values

export class Scene {
  constructor(renderer, opt = {}) {
    this.r = renderer; this.low = !!opt.low; renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.NeutralToneMapping; renderer.autoClear = false; renderer.setClearColor(new T.Color().setRGB(.0086, .0052, .0048), 1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.t = 0; this.exp = 1; this.rand = rng(5);
    const blank = new T.DataTexture(new Uint8Array([60, 56, 58, 255]), 1, 1); blank.needsUpdate = true;
    this.U = { uTime: { value: 0 }, uExp: { value: 1 }, uBg: { value: blank }, uP2U: { value: new T.Matrix3() }, uEye: { value: new T.Vector3(0, -8, 14) }, uTint: { value: new T.Vector3(1, 1, 1) } };
    // background: the camera picture, or the photo laid on the table
    this.bgMat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uBg: this.U.uBg, uCrop: { value: new T.Vector4(0, 0, 1, 1) } }, vertexShader: 'uniform vec4 uCrop;varying vec2 u;void main(){vec2 q=position.xy*.5+.5;u=uCrop.xy+vec2(q.x,1.-q.y)*uCrop.zw;gl_Position=vec4(position.xy,.9999,1.);}', fragmentShader: 'uniform sampler2D uBg;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(uBg,u).rgb,1.);}' });
    this.bg = new T.Mesh(new T.PlaneGeometry(2, 2), this.bgMat); this.bg.frustumCulled = false; this.bg.renderOrder = -100; this.scene.add(this.bg);
    this.table = new T.Mesh(new T.PlaneGeometry(46, 34), new T.ShaderMaterial({ depthWrite: false, uniforms: { ...this.U, uMix: { value: 1 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*viewMatrix*vec4(position.xy,0.,1.);}', fragmentShader: S.COMMON + 'varying vec2 p;void main(){vec3 h=uP2U*vec3(p,1.);vec2 u=h.xy/h.z;vec2 e=smoothstep(vec2(0.),vec2(.03),u)*smoothstep(vec2(0.),vec2(.03),1.-u);vec3 c=texture2D(uBg,clamp(u,.002,.998)).rgb;vec3 f=vec3(.105,.095,.10)*(.86+.28*vn(vec3(p*7.,1.)));f=mix(f,vec3(.090,.063,.059),smoothstep(9.,16.5,length(p)));c=mix(f,c,1.);gl_FragColor=vec4(mix(f,c,h.z>0.?e.x*e.y:0.),1.);}' }));
    this.table.renderOrder = -99; this.table.visible = false; this.scene.add(this.table);
    // lights
    const envScene = new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(5, 48, 24), new T.ShaderMaterial({ side: T.BackSide, uniforms: this.U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: S.COMMON + 'varying vec3 d;void main(){vec3 c=env(normalize(d));gl_FragColor=vec4(c*c*.6+c*.25,1.);}' })));
    const pm = new T.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(envScene, .02).texture; this.scene.environmentIntensity = .95; pm.dispose();
    const sun = this.sun = new T.DirectionalLight('#fff0dd', 2.1); sun.position.set(-7, -1.5, 13); sun.castShadow = true; const sh = sun.shadow; sh.mapSize.set(opt.low ? 1024 : 2048, opt.low ? 1024 : 2048); Object.assign(sh.camera, { left: -10, right: 10, top: 7.5, bottom: -7.5, near: 2, far: 30 }); sh.camera.up.set(0, 1, 0); sh.radius = 5; sh.bias = -.0012; sh.normalBias = .02; this.scene.add(sun, sun.target); this.scene.add(new T.AmbientLight('#cfd6ff', .25));
    this.shadowPlane = new T.Mesh(new T.PlaneGeometry(22, 16), new T.ShadowMaterial({ opacity: .34, depthWrite: false })); this.shadowPlane.position.z = .006; this.shadowPlane.receiveShadow = true; this.shadowPlane.renderOrder = -20; this.scene.add(this.shadowPlane);
    this.mask = new T.Mesh(new T.PlaneGeometry(60, 40), new T.MeshBasicMaterial({ colorWrite: false })); this.mask.position.z = -.004; this.mask.renderOrder = -90; this.scene.add(this.mask);   // hides anything under the paper
    this.solid = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, clearcoat: .35, clearcoatRoughness: .3 });
    this.glaze = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .30, clearcoat: 1, clearcoatRoughness: .08 });
    this.bread = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .62, sheen: .3 }); this.lava = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .15, clearcoat: 1, emissive: '#ff3c00', emissiveIntensity: .30 }); this.sauce = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .18, clearcoat: 1 });
    this.glassMat = new T.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...this.U, uCol: { value: new T.Vector3(.86, .95, .97) } }, vertexShader: S.GLASS_V, fragmentShader: S.GLASS_F });
    this.initDrops(); this.sides = LAYOUT.map((L, i) => this.build(L, i)); this.active = -1; this.kickT = 0; this.queue = []; this.near = .4; this.far = 220;
    this._v = new T.Vector3(); this._q = new T.Quaternion(); this._m = new T.Matrix4();
  }

  build(L, si) {
    const root = new T.Group(), S0 = { root, L, drinks: [], anim: [], glit: [], amt: 0 }; root.visible = false; this.scene.add(root);
    L.drinks.forEach((d, i) => S0.drinks.push(this.drink(d, root, i)));
    for (const g of L.glitter) {
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { ...this.U, uHalf: { value: new T.Vector2(...g.h) }, uShape: { value: new T.Vector4(g.k, g.r, g.d, 0) }, uA: { value: col3(g.a) }, uB2: { value: col3(g.b) }, uOn: { value: 0 } }, vertexShader: S.GLITTER_V, fragmentShader: S.GLITTER_F });
      const q = new T.Mesh(new T.PlaneGeometry(1, 1), m); q.position.set(g.p[0], g.p[1], .012); q.frustumCulled = false; q.renderOrder = -10; root.add(q); S0.glit.push(m);
    }
    this.stars(L, S0, root);
    if (L.shark) this.sharkPool(L.shark, S0, root);
    (L.burgers || []).forEach(b => this.burger(b, S0, root));
    if (L.dog) { const m = new T.Mesh(chiliDog(), this.solid); m.castShadow = true; const g = this.standing(root, L.dog[0], L.dog[1], L.dog[2], .24); g.pivot.add(m); S0.anim.push((t, on, dt, lean) => { this.pose(g, on, lean * .55, .05 * sin(t * 1.1), .035 * abs(sin(t * 2.2)), .06 * sin(t * .9)); }); S0.tap = S0.tap || []; }
    if (L.fries) for (let i = 0; i < L.fries.length; i++) { const m = new T.Mesh(curlyFry(i + 2), this.solid); m.castShadow = true; const g = this.standing(root, ...at(...L.fries[i]), .62, .2); g.pivot.add(m); S0.anim.push((t, on, dt, lean) => { const b = max(0, sin(t * 1.9 - i * .7)); this.pose(g, on, lean * .8, t * .8 + i, .22 * b * b, .10 * sin(t * 2 + i)); m.scale.y = 1 + .22 * sin(t * 5.2 + i) * exp(-3 * ((t * .3 + i * .17) % 1)) + .1 * b; }); }
    if (L.bubbles) { const g = new T.InstancedBufferGeometry().copy(new T.IcosahedronGeometry(1, 3)), n = 46, s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = this.rand(); g.setAttribute('iSeed', new T.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...this.U, uOn: { value: 0 }, uC: { value: new T.Vector3(L.bubbles.p[0], L.bubbles.p[1], 0) }, uHalf: { value: new T.Vector2(...L.bubbles.h) } }, vertexShader: S.BUBBLE_V, fragmentShader: S.BUBBLE_F }), q = new T.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 60; root.add(q); S0.anim.push((t, on) => { m.uniforms.uOn.value = on; }); }
    return S0;
  }
  standing(root, x, y, s, foot) { const g = new T.Group(), pivot = new T.Group(); g.position.set(x, y, 0); g.add(pivot); root.add(g); return { g, pivot, x, y, s, foot, i: x }; }
  // Models lean back toward the top of the page when the phone looks straight down, and stand up as it drops lower.
  pose(o, on, lean, spin = 0, lift = 0, rock = 0, rockZ = 0) {
    const e = on <= 0 ? 0 : on >= 1 ? 1 : 1 + 2.4 * (on - 1) ** 3 + 1.4 * (on - 1) ** 2; o.g.visible = e > .002; const s = max(.0001, e) * o.s;
    o.pivot.quaternion.setFromEuler(new T.Euler(PI / 2 - lean + rock, 0, 0)).multiply(this._q2 ? this._q2.setFromEuler(new T.Euler(0, spin, rockZ)) : (this._q2 = new T.Quaternion()).setFromEuler(new T.Euler(0, spin, rockZ)));
    o.pivot.scale.setScalar(s); o.pivot.position.set(0, 0, o.foot * s * sin(lean) + lift + (1 - min(1, on)) * -.1);
  }
  drink(d, root, i) {
    const V = vessel(d.v), o = this.standing(root, d.p[0], d.p[1], d.s * 1.0, V.out.r(0)); o.d = d; o.V = V; o.i = i;
    if (d.coral) o.foot = .42; const top = col3(d.top), low = col3(d.low);
    const lm = new T.ShaderMaterial({ side: T.DoubleSide, transparent: !!d.fish, forceSinglePass: true, uniforms: { ...this.U, uAlpha: { value: d.fish ? .58 : 1 }, uTop: { value: top }, uLow: { value: low }, uFoam: { value: col3(d.foamC || '#fff6e8') }, uKind: { value: new T.Vector4(d.op, d.foam || 0, d.fizz || 0, d.slush || 0) } }, vertexShader: S.LIQUID_V, fragmentShader: S.LIQUID_F });
    o.liq = new Liquid(d, V, lm); o.liq.mesh.renderOrder = 20; o.pivot.add(o.liq.mesh); o.run = [0, 1, 2].map(() => { const r = new Runner(d, V, lm); o.pivot.add(r.mesh); return r; });
    if (d.mug || d.v === 'pineapple') { const m = new T.Mesh(d.mug ? mugGeometry(V, ...d.mug) : pineappleGeometry(V), d.mug ? this.glaze : this.solid); m.castShadow = m.receiveShadow = true; o.pivot.add(m); }
    else { const m = new T.Mesh(glassGeometry(V), this.glassMat); m.renderOrder = 30; o.pivot.add(m); }
    if (d.coral) { const m = new T.Mesh(coralStem(), this.solid); m.castShadow = true; o.pivot.add(m); }
    const P = new Parts(); P.ice = new Parts(); d.g(P); if (d.salt) { const r = rng(3); for (let k = 0; k < 170; k++) { const a = r() * TAU, y = V.rim - r() * r() * .13; P.add(new T.BoxGeometry(.03, .03, .03), r() < .3 ? '#d9563a' : '#fff4e8', mat(cos(a) * (V.out.r(y) + .008), y, sin(a) * (V.out.r(y) + .008), r() * 3, r() * 3, 0)); } }
    if (P.ice.p.length) { const im = new T.Mesh(P.ice.geometry(), new T.ShaderMaterial({ uniforms: { ...this.U, uCol: { value: top.clone().lerp(new T.Color(1, 1, 1), .45) } }, vertexShader: S.GLASS_V, fragmentShader: S.ICE_F })); im.renderOrder = 6; o.ice = im; o.pivot.add(im); }
    const gm = new T.Mesh(P.geometry(), this.solid); gm.castShadow = true; gm.renderOrder = 5; o.pivot.add(gm);
    if (d.fish) { o.fish = [fish('#ff8a1f', '#e8460c'), fish('#ffd43b', '#f08a00', .82), fish('#ff6fae', '#b8146a', .72)].map((g, k) => { const m = new T.Mesh(g, this.solid); m.renderOrder = 4; o.pivot.add(m); return { m, r: .34 + .10 * k, y: .42 + .26 * k, w: (k % 2 ? -1 : 1) * (.9 + .25 * k), p: k * 2.1 }; }); }
    if (d.boba) { const g = new T.InstancedMesh(new T.SphereGeometry(.07, 16, 12), new T.MeshPhysicalMaterial({ color: '#ffb02e', roughness: .08, clearcoat: 1, emissive: '#ff7a00', emissiveIntensity: .25 }), 22); g.renderOrder = 6; g.frustumCulled = false; o.pivot.add(g); o.boba = g; }
    if (d.flame || d.smoke) { const f = d.flame || d.smoke; const m = this.flame(f[0], f[1], !!d.smoke); m.position.set(0, f[2], 0); o.pivot.add(m); }
    if (d.ring) { const m = new T.Mesh(new T.RingGeometry(.78, 1.0, 96, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { ...this.U, uOn: { value: 1 } }, vertexShader: S.RING_V, fragmentShader: S.RING_F })); m.position.y = 1.0; m.renderOrder = 40; o.pivot.add(m); o.ring = m; }
    // puddle on the paper
    const b = Array.from({ length: 14 }, () => new T.Vector3()), pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.U, uB: { value: b }, uCol: { value: top.clone().lerp(low, .4) }, uOpq: { value: d.slush ? .95 : d.op * .55 } }, vertexShader: S.PUDDLE_V, fragmentShader: S.PUDDLE_F });
    o.pud = new T.Mesh(new T.PlaneGeometry(1, 1), pm); o.pud.position.z = .02; o.pud.renderOrder = 0; o.pud.frustumCulled = false; o.pud.visible = false; root.add(o.pud); o.blobs = b.map(() => ({ x: 0, y: 0, r: 0, v: 0, age: 99 })); o.col = top.clone().lerp(low, .35);
    o.rock = o.rockV = o.rockZ = o.rockZV = 0; o.phase = this.rand() * 9; return o;
  }
  flame(w, h, smoke) { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uTime: this.U.uTime, uEye: this.U.uEye, uSz: { value: new T.Vector2(w, h) }, uUp: { value: new T.Vector3(0, 0, 1) }, uSeed: { value: this.rand() }, uSmoke: { value: smoke ? 1 : 0 } }, vertexShader: S.FLAME_V, fragmentShader: S.FLAME_F })); m.frustumCulled = false; m.renderOrder = 50; (this.flames = this.flames || []).push(m); return m; }
  burger(b, S0, root) {
    const L = burger(b.sauce, b), o = this.standing(root, b.p[0], b.p[1], b.s, .5), ms = L.map(l => { const m = new T.Mesh(l.geo, l.sauce ? (b.flame ? this.lava : this.sauce) : this.bread); m.castShadow = m.receiveShadow = true; m.position.y = l.y; o.pivot.add(m); return { m, y: l.y }; }); let f = null; if (b.flame) { f = [this.flame(1.5, 1.5), this.flame(.95, 1.15)]; f[0].position.set(0, .72, -.15); f[1].position.set(.25, .62, .25); f.forEach(x => o.pivot.add(x)); }
    o.hop = 0; o.name = b.n; S0.snacks = S0.snacks || []; S0.snacks.push(o); let next = 2 + this.rand() * 4;
    S0.anim.push((t, on, dt, lean) => { if ((next -= dt) < 0) { next = 5 + this.rand() * 4; o.hop = 1.0; } o.hop = max(0, o.hop - dt * .85); const u = 1 - o.hop, k = o.hop > 0 ? sin(PI * min(1, u * 1.15)) * exp(-u * 1.1) * 1.35 : 0; ms.forEach((l, i) => { l.m.position.y = l.y + max(0, k) * .20 * i; l.m.rotation.y = max(0, k) * .35 * (i % 2 ? 1 : -1); }); if (f) f.forEach(x => x.position.y = .62 + max(0, k) * .8); this.pose(o, on, lean * .82, .25 * sin(t * .5), 0, .03 * sin(t * 1.3));
      if (b.flame && on > .9 && this.rand() < dt * 9) { const a = this.rand() * TAU; this.spark(b.p[0] + cos(a) * .35, b.p[1] + sin(a) * .25 + .5 * sin(lean), .8, cos(a) * .4, .5 * sin(lean) + sin(a) * .3, 1.5 + this.rand()); } });
  }
  sharkPool([x, y, r], S0, root) {
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.U, uOn: { value: 0 }, uHit: { value: new T.Vector4(0, 0, -9, 0) } }, vertexShader: S.RING_V, fragmentShader: S.POOL_F }), p = new T.Mesh(new T.CircleGeometry(1.06, 72), m); p.position.set(x, y, .016); p.scale.setScalar(r); p.renderOrder = -5; root.add(p);
    const s = new T.Mesh(shark(), this.solid), g = new T.Group(); s.castShadow = true; g.add(s); s.rotation.x = PI / 2; root.add(g); let a = 0, jump = -1, wait = 3.2, sx = 0, sy = 0, dir = 0; const col = col3('#bfeef2'); S0.shark = { hop: () => { if (jump < 0) wait = 0; } };
    S0.anim.push((t, on, dt) => { m.uniforms.uOn.value = on; g.visible = on > .4; const R = r * .56, k = .92 * r;
      if (jump < 0) { a += dt * 1.15; wait -= dt; g.position.set(x + cos(a) * R, y + sin(a) * R, -.035 + .025 * sin(t * 3)); g.rotation.set(0, 0, a + PI / 2 + .10 * sin(t * 6), 'ZYX'); g.scale.setScalar(k); if (wait < 0 && on >= 1) { jump = 0; dir = a + PI / 2; sx = g.position.x; sy = g.position.y; this.splash(sx, sy, .02, col, 14, 1.5); m.uniforms.uHit.value.set((sx - x) / r, (sy - y) / r, t, 1); } }
      else { jump += dt / 1.15; const u = min(1, jump), D = r * 1.05, h = 4 * u * (1 - u) * 1.45; g.position.set(sx + cos(dir) * D * u, sy + sin(dir) * D * u, -.10 + h); const pit = Math.atan2(1.45 * 4 * (1 - 2 * u), D); g.rotation.set(0, 0, dir, 'ZYX'); g.rotation.y = -pit * .95; g.scale.setScalar(k * (1 + .25 * sin(PI * u))); if (jump >= 1) { const ex = g.position.x, ey = g.position.y; this.splash(ex, ey, .02, col, 24, 2.2); m.uniforms.uHit.value.set((ex - x) / r, (ey - y) / r, t, 1.5); jump = -1; wait = 5.5 + this.rand() * 3; a = Math.atan2(ey - y, ex - x); } } });
  }
  stars(L, S0, root) {
    const list = []; for (const g of L.glitter) for (let i = 0; i < g.st; i++) { let u = this.rand() * 2 - 1, v = this.rand() * 2 - 1; if (g.k === 2) { const s = (this.rand() * 4) | 0; if (s & 1) u = s & 2 ? 1 : -1; else v = s & 2 ? 1 : -1; } else if (g.k === 0) { const a = u * PI, r = sqrt(abs(v)); u = cos(a) * r; v = sin(a) * r; } list.push([g.p[0] + u * g.h[0], g.p[1] + v * g.h[1], this.rand() < .5 ? g.a : g.b]); }
    for (const d of L.drinks) for (let i = 0; i < 4; i++) { const a = this.rand() * TAU; list.push([d.p[0] + cos(a) * .6, d.p[1] + sin(a) * .5 + .4, i & 1 ? '#fff3c4' : d.top]); }
    const n = list.length, g = new T.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); const P = new Float32Array(n * 4), Q = new Float32Array(n * 4), K = new Float32Array(n * 3);
    list.forEach((s, i) => { P.set([s[0], s[1], 0, 1], i * 4); Q.set([this.rand(), this.rand(), this.rand(), this.rand()], i * 4); const c = col3(s[2]); K.set([c.r, c.g, c.b], i * 3); }); g.setAttribute('iPos', new T.InstancedBufferAttribute(P, 4)); g.setAttribute('iSeed', new T.InstancedBufferAttribute(Q, 4)); g.setAttribute('iCol', new T.InstancedBufferAttribute(K, 3)); g.instanceCount = n;
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { uTime: this.U.uTime, uEye: this.U.uEye, uAsp: { value: 1 }, uSize: { value: 1 } }, vertexShader: S.STAR_V, fragmentShader: S.STAR_F }); S0.star = new T.Mesh(g, m); S0.star.frustumCulled = false; S0.star.renderOrder = 70; root.add(S0.star);
  }

  // ---------- droplets ----------
  initDrops() {
    const n = this.nd = 320, g = new T.IcosahedronGeometry(1, 3); this.dcol = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('iCol', this.dcol);
    this.dm = new T.InstancedMesh(g, new T.ShaderMaterial({ uniforms: this.U, vertexShader: S.DROP_V, fragmentShader: S.DROP_F }), n); this.dm.frustumCulled = false; this.dm.renderOrder = 36; this.dm.count = n; this.dm.castShadow = false; this.scene.add(this.dm); this.drops = Array.from({ length: n }, () => ({ on: false, p: new T.Vector3(), v: new T.Vector3(), g: new T.Vector3(), r: 0, o: null, life: 0 })); this.di = 0; const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.dm.setMatrixAt(i, z);
    const m = 40, sg = new T.IcosahedronGeometry(1, 1); this.sm = new T.InstancedMesh(sg, new T.MeshBasicMaterial({ color: '#ffb347', toneMapped: false }), m); this.sm.frustumCulled = false; this.sparks = Array.from({ length: m }, () => ({ l: 0, p: new T.Vector3(), v: new T.Vector3() })); for (let i = 0; i < m; i++) this.sm.setMatrixAt(i, z); this.si = 0; this.scene.add(this.sm);
  }
  spark(x, y, z, vx, vy, vz) { const s = this.sparks[this.si++ % this.sparks.length]; s.l = 1; s.p.set(x, y, z); s.v.set(vx, vy, vz); }
  drop(p, v, r, col, o, gv) { const i = this.di++ % this.nd, d = this.drops[i]; d.on = true; d.p.copy(p); d.v.copy(v); d.r = r; d.o = o; d.life = 0; d.g.copy(gv); this.dcol.setXYZ(i, col.r, col.g, col.b); this.dcol.needsUpdate = true; }
  splash(x, y, z, col, n, pw) { const p = new T.Vector3(), v = new T.Vector3(), g = new T.Vector3(0, 0, -15); for (let i = 0; i < n; i++) { const a = this.rand() * TAU, s = pw * (.35 + .5 * this.rand()); p.set(x + cos(a) * .10, y + sin(a) * .10, z); v.set(cos(a) * s * .7, sin(a) * s * .7, pw * (1.0 + 1.1 * this.rand())); this.drop(p, v, .022 + .035 * this.rand(), col, null, g); } }
  blob(o, x, y, vol) {
    let best = null, bd = 9; for (const b of o.blobs) if (b.v > 0) { const d = hypot(b.x - x, b.y - y) - b.r * .55; if (d < bd) { bd = d; best = b; } }
    if (!best || bd > .06) { const f = o.blobs.find(b => b.v <= 0); if (f) { f.x = x; f.y = y; f.r = .02; f.v = 0; f.age = 0; best = f; } } if (!best) return; const k = vol / (best.v + vol + 1e-6) * .5; best.x += (x - best.x) * k; best.y += (y - best.y) * k; best.v = min(.17, best.v + vol); best.age = min(best.age, .8);
  }

  // ---------- one step ----------
  setSide(i) { if (i === this.active) return; this.active = i; if (i >= 0) { const s = this.sides[i]; if (s.amt <= 0) s.t0 = this.t; this.queue = []; this.kickT = 2.0; } }
  bump(o, power = 1, ang) {              // someone knocks the drink
    const a = ang ?? this.rand() * TAU, v = o.liq.visc; o.liq.kick(cos(a) * 5.4 * power * sqrt(v), sin(a) * 5.4 * power * sqrt(v)); o.rockV += -sin(a) * 1.5 * power; o.rockZV += -cos(a) * 1.5 * power; o.liq.agit = min(1.4, o.liq.agit + .35 * power);
  }
  tap(nx, ny) {                         // screen position, -1..1
    const s = this.sides[this.active]; if (!s) return null; let best = null, bd = .22; const v = this._v, asp = this.asp || 1;
    const test = (g, h, f) => { v.set(0, h, 0).applyMatrix4(g.pivot.matrixWorld).applyMatrix4(this.cam.matrixWorldInverse).applyMatrix4(this.cam.projectionMatrix); const d = hypot((v.x - nx) * asp, v.y - ny); if (d < bd) { bd = d; best = f; } };
    for (const o of s.drinks) for (const h of [.4, 1, 1.6]) test(o, h, { n: o.d.n, go: () => { this.bump(o, 1.55); this.lip(o, 9); } }); for (const o of s.snacks || []) test(o, .5, { n: o.name, go: () => { o.hop = 1; } });
    if (s.shark) { v.set(s.L.shark[0], s.L.shark[1], 0).applyMatrix4(this.cam.matrixWorldInverse).applyMatrix4(this.cam.projectionMatrix); if (hypot((v.x - nx) * asp, v.y - ny) < bd) best = { n: 'Shark Snacks', go: s.shark.hop }; }
    if (best) best.go(); return best && best.n;
  }
  lip(o, n) {                           // droplets thrown from the lip
    const a = o.liq.overA || this.rand() * TAU, p = new T.Vector3(), v = new T.Vector3(), g = this.down(o), R = o.V.out.r(o.V.rim), q = o.pivot; for (let i = 0; i < n; i++) { const b = a + (this.rand() - .5) * 1.1, s = .5 + this.rand(); p.set(cos(b) * R, o.V.rim + .05, sin(b) * R).applyMatrix4(q.matrixWorld); v.set(cos(b) * 1.1 * s, 1.0 + 1.5 * this.rand(), sin(b) * 1.1 * s).applyQuaternion(q.quaternion); this.drop(p, v, (.022 + .038 * this.rand()) * o.s, o.col, o, g); }
  }
  down(o) { return new T.Vector3(0, -1, 0).applyQuaternion(o.pivot.quaternion).multiplyScalar(8).add(new T.Vector3(0, 0, -6)); }

  step(dt) {
    dt = min(dt, .05); this.t += dt; this.U.uTime.value = this.t; const t = this.t, eye = this.U.uEye.value;
    // the phone's own movement sloshes the glasses
    const e = this._e || (this._e = eye.clone()), ev = this._ev || (this._ev = new T.Vector3()), nv = this._v.copy(eye).sub(e).divideScalar(max(dt, .004)); e.copy(eye); if (nv.length() > 90) nv.set(0, 0, 0); const ax = clamp(nv.x - ev.x, -9, 9), ay = clamp(nv.y - ev.y, -9, 9); ev.lerp(nv, min(1, dt * 7)); const shake = this.moving === false ? 0 : .040;
    // lean: keep the glasses side-on to a camera that is overhead
    const phi = Math.atan2(-eye.y, max(.1, eye.z)), side = Math.atan2(hypot(eye.x, eye.y), max(.1, eye.z)), want = clamp(1.02 - phi, 0, 1.06) * (1 - smooth(.72, 1.18, side)); this.lean = this.lean === undefined ? want : this.lean + (want - this.lean) * min(1, dt * 3.5);
    this.sides.forEach((s, si) => {
      const act = si === this.active; s.amt = clamp(s.amt + (act ? dt / 2.4 : -dt / .45), 0, 1); s.root.visible = s.amt > 0; if (!s.root.visible) { for (const o of s.drinks) for (const b of o.blobs) b.v = 0; return; }
      const on = x => clamp((s.amt * 2.4 - (x + 8.5) / 17 * 1.3) / .9, 0, 1), fade = smooth(.15, .7, s.amt);
      s.glit.forEach(m => { m.uniforms.uOn.value = fade; m.uniforms.uShape.value.w = max(0, 1 - s.amt * 1.1) * 2; }); s.star.visible = s.amt > .5;
      s.anim.forEach(f => f(t, on(0), dt, this.lean));
      if (act && s.amt >= 1 && (this.kickT -= dt) < 0) { this.kickT = .55 + this.rand() * .7; if (!this.queue.length) this.queue = s.drinks.map((_, i) => i).sort(() => this.rand() - .5); this.bump(s.drinks[this.queue.pop()], .95 + .35 * this.rand(), (this.rand() < .72 ? PI / 2 + (this.rand() - .5) * 2.0 : this.rand() * TAU)); }
      for (const o of s.drinks) this.stepDrink(o, on(o.x), dt, t, ax * shake, ay * shake);
    });
    if (this.flames) for (const f of this.flames) { const u = f.material.uniforms.uUp.value; u.set(0, 1, 0).applyQuaternion(f.parent.quaternion).normalize(); f.visible = f.parent.parent.visible; }
    this.stepDrops(dt);
  }
  stepDrink(o, on, dt, t, ax, ay) {
    const L = o.liq, k = 78, c = 5.2; o.rockV += (-k * o.rock - c * o.rockV) * dt; o.rock += o.rockV * dt; o.rockZV += (-k * o.rockZ - c * o.rockZV) * dt; o.rockZ += o.rockZV * dt;
    if (on > 0 && !o.born) { o.born = true; L.kick((this.rand() - .5) * 9, 5); } if (on <= 0) o.born = false;
    this.pose(o, on, this.lean, 0, 0, o.rock * .55, o.rockZ * .55); if (!o.g.visible) return; o.g.updateMatrixWorld(true);
    L.kick(-ax, ay * cos(this.lean)); L.vx += .10 * sin(t * 2.1 + o.phase); L.vz += .10 * cos(t * 1.7 + o.phase); L.step(dt); L.update(t);
    if (L.over > .008 && on >= 1) { o.cool = (o.cool || 0) - dt; const free = o.run.find(r => !r.on); const near = o.run.some(r => r.on && abs(Math.atan2(sin(r.a - L.overA), cos(r.a - L.overA))) < .55); if (o.cool <= 0 && free && near && L.over > .05) { free.start(L.overA + (this.rand() < .5 ? -1 : 1) * (.6 + .35 * this.rand()), .4 + L.over * 3.5); o.cool = .2; } else if (o.cool <= 0 && near) { o.cool = .3; this.lip(o, 1 + (L.over * 20 | 0)); } else if (o.cool <= 0 && free) { free.start(L.overA, .55 + L.over * 5); o.cool = .16; this.lip(o, 2 + (L.over * 34 | 0)); } }
    const g = this.down(o), p = this._v; for (const r of o.run) { const out = r.step(dt, L.visc); if (out > 0) { r.drip += dt * out * 20; while (r.drip > 1) { r.drip--; r.tip(p).applyMatrix4(o.pivot.matrixWorld); if (o.V.drip > 0 || p.z > .25) this.drop(p, new T.Vector3((this.rand() - .5) * .2, (this.rand() - .5) * .2, 0), (.035 + .03 * this.rand()) * o.s, o.col, o, g); else this.blob(o, p.x + cos(r.a) * .10, p.y - sin(r.a) * .10, .0055); } } }
    // puddle grows, creeps, then dries up
    let x0 = 99, y0 = 99, x1 = -99, y1 = -99, any = false; const U = o.pud.material.uniforms.uB.value; o.blobs.forEach((b, i) => { b.age += dt; if (b.age > 3.5) b.v -= dt * .014; const w = b.v > 0 ? sqrt(b.v) * 1.15 : 0; b.r += (w - b.r) * min(1, dt * (w > b.r ? 5 : 2)); if (b.v <= 0 && b.r < .012) b.r = 0; U[i].set(b.x, b.y, b.r * on); if (b.r > 0) { any = true; const q = b.r * 1.7; x0 = min(x0, b.x - q); x1 = max(x1, b.x + q); y0 = min(y0, b.y - q); y1 = max(y1, b.y + q); } }); o.pud.visible = any; if (any) { o.pud.position.set((x0 + x1) / 2, (y0 + y1) / 2, .02); o.pud.scale.set(x1 - x0, y1 - y0, 1); }
    if (o.ice) { const ix = clamp(-L.tz * .7, -.4, .4), iz = clamp(L.tx * .7, -.4, .4); o.ice.rotation.set(ix, 0, iz); o.ice.position.set(L.L * iz * .9, .02 * sin(t * 1.7 + o.phase) - .02, -L.L * ix * .9); }
    if (o.fish) for (const f of o.fish) { const a = t * f.w + f.p, y = f.y + .06 * sin(t * 1.3 + f.p); f.m.position.set(cos(a) * f.r, y, sin(a) * f.r); f.m.rotation.set(0, -a - (f.w > 0 ? PI / 2 : -PI / 2) + .22 * sin(t * 9 + f.p), 0); }
    if (o.ring) { o.ring.rotation.set(PI / 2 + .30 + .05 * sin(t), .16 * sin(t * .7), 0); }
    if (o.boba) { const m = this._m2 || (this._m2 = new T.Matrix4()); for (let i = 0; i < 22; i++) { const a = i * 2.4 + t * .12, r = .60 * sqrt((i + .5) / 22), x = cos(a) * r, z = sin(a) * r, fl = i % 3; let y = fl ? L.height(x, z, r, .68, t) + .015 : 1.0 + .12 * (i % 4); m.makeTranslation(x, min(y, o.V.rim + .12), z); o.boba.setMatrixAt(i, m); } o.boba.instanceMatrix.needsUpdate = true; }
  }
  stepDrops(dt) {
    const m = this._m, q = this._q, s = this._s || (this._s = new T.Vector3()), up = this._up || (this._up = new T.Vector3(0, 1, 0)), n = this._n || (this._n = new T.Vector3()), extra = [];
    this.drops.forEach((d, i) => { if (!d.on) return; d.life += dt; d.v.addScaledVector(d.g, dt); d.p.addScaledVector(d.v, dt); if (d.p.z < .01 || d.life > 2.5) { d.on = false; m.makeScale(0, 0, 0); this.dm.setMatrixAt(i, m); if (d.o && d.life < 2.5) { this.blob(d.o, d.p.x, d.p.y, d.r * d.r * 5.5); if (d.v.z < -2.6 && d.r > .036 && this.rand() < .6) { d.c = d.o.col; extra.push(d); } } return; }
      const sp = d.v.length(), st = 1 + min(1.1, sp * .13); q.setFromUnitVectors(up, n.copy(d.v).normalize()); s.set(d.r / sqrt(st), d.r * st, d.r / sqrt(st)); m.compose(d.p, q, s); this.dm.setMatrixAt(i, m); });
    for (const d of extra) for (let k = 0; k < 3; k++) { const a = this.rand() * TAU; this.drop(n.set(d.p.x, d.p.y, .02), s.set(cos(a) * .7, sin(a) * .7, 1.1 + this.rand()), d.r * .38, d.c, null, up.clone().set(0, 0, -14)); up.set(0, 1, 0); }
    this.dm.instanceMatrix.needsUpdate = true;
    this.sparks.forEach((k, i) => { if (k.l <= 0) return; k.l -= dt * .8; k.v.x += sin(this.t * 7 + i) * dt * 1.5; k.p.addScaledVector(k.v, dt); const r = max(0, k.l) * .022; m.makeScale(r, r, r); m.setPosition(k.p); this.sm.setMatrixAt(i, m); }); this.sm.instanceMatrix.needsUpdate = true;
  }

  // ---------- camera ----------
  setView(R, t, l, r, b, tp) {          // camera point = R p + t (x right, y down, z forward); l..tp are view slopes
    this.cam.matrixWorldInverse.fromArray([R[0], -R[3], -R[6], 0, R[1], -R[4], -R[7], 0, R[2], -R[5], -R[8], 0, t[0], -t[1], -t[2], 1]); this.cam.matrixWorld.copy(this.cam.matrixWorldInverse).invert(); this.cam.matrix.copy(this.cam.matrixWorld);
    const w = this.cam.matrixWorld.elements; this.U.uEye.value.set(w[12], w[13], w[14]); const n = max(.05, min(2, abs(t[2]) * .06)), f = 160; this.cam.projectionMatrix.makePerspective(l * n, r * n, tp * n, b * n, n, f); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert(); this.asp = (r - l) / (tp - b);
  }
  // Frame geometry: f in frame pixels for a frame w x h shown "cover" in a view of aspect asp.
  liveView(pose, f, w, h, asp) { const fa = w / h, vw = asp > fa ? w : h * asp, vh = asp > fa ? w / asp : h; this.setView(pose.R, pose.t, -vw / 2 / f, vw / 2 / f, -vh / 2 / f, vh / 2 / f); this.crop(w, h, asp); const cx = w / 2, cy = h / 2, R = pose.R, t = pose.t; this.setP2U([(f * R[0] + cx * R[6]) / w, (f * R[1] + cx * R[7]) / w, (f * t[0] + cx * t[2]) / w, (f * R[3] + cy * R[6]) / h, (f * R[4] + cy * R[7]) / h, (f * t[1] + cy * t[2]) / h, R[6], R[7], t[2]]); }
  crop(w, h, asp) { const fa = w / h, cw = asp > fa ? 1 : asp / fa, ch = asp > fa ? fa / asp : 1; this.bgMat.uniforms.uCrop.value.set((1 - cw) / 2, (1 - ch) / 2, cw, ch); }
  setP2U(m) { this.U.uP2U.value.set(...m); }
  setBackground(tex, photo) { this.U.uBg.value = tex; this.bg.visible = !photo; this.table.visible = !!photo; }
  setLight(level, tint) { this.U.uExp.value = level; this.r.toneMappingExposure = level * 1.02; if (tint) this.U.uTint.value.set(...tint); }
  render() { this.r.clear(); this.r.render(this.scene, this.cam); }
}

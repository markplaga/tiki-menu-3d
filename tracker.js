// Menu tracker: finds a flat printed page in a camera frame and follows it.
// Plain JavaScript, no dependencies. Runs in a Web Worker, on the main thread, or in Node.
//
//   Detection  FAST corners + rotated BRIEF descriptors matched against a small trained
//              database (features.bin), then RANSAC.
//   Tracking   Patches of the reference page are warped into the predicted view and matched
//              by normalised correlation, coarse to fine, then a 6-degree pose is fitted.
//              Each frame is matched to the reference itself, so nothing drifts.
//
// Page coordinates are inches from the page centre: x right, y up, z out of the paper.
// Pose is computer-vision style: camera point = R * page point + t, looking along +z.

export const PAGE_W = 17, PAGE_H = 11, REF_PPI = 100;

// ---------- small maths ----------
export function mul3(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
  return o;
}
export function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  const s = 1 / D;
  return [A * s, (c * h - b * i) * s, (b * f - c * e) * s, B * s, (a * i - c * g) * s, (c * d - a * f) * s,
    C * s, (b * g - a * h) * s, (a * e - b * d) * s];
}
function solveSym(A, b, n) {            // Cholesky solve, A is n*n row-major (destroyed)
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * n + j];
    for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k];
    if (i === j) { if (s <= 1e-14) return null; A[i * n + i] = Math.sqrt(s); }
    else A[i * n + j] = s / A[j * n + j];
  }
  const x = new Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * x[k]; x[i] = s / A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * x[k]; x[i] = s / A[i * n + i]; }
  return x;
}
export function rodrigues(w) {
  const th = Math.hypot(w[0], w[1], w[2]);
  if (th < 1e-9) return [1, -w[2], w[1], w[2], 1, -w[0], -w[1], w[0], 1];
  const x = w[0] / th, y = w[1] / th, z = w[2] / th, c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s,
    z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}
export function logRot(R) {
  const c = Math.min(1, Math.max(-1, (R[0] + R[4] + R[8] - 1) / 2)), th = Math.acos(c);
  const v = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
  const k = th < 1e-6 ? 0.5 : th / (2 * Math.sin(th));
  return v.map(a => a * k);
}
function orthonormalise(R) {
  let [a, b, c, d, e, f] = [R[0], R[3], R[6], R[1], R[4], R[7]];      // first two columns
  let n = 1 / Math.hypot(a, b, c); a *= n; b *= n; c *= n;
  let k = a * d + b * e + c * f; d -= k * a; e -= k * b; f -= k * c;
  n = 1 / Math.hypot(d, e, f); d *= n; e *= n; f *= n;
  return [a, d, b * f - c * e, b, e, c * d - a * f, c, f, a * e - b * d];
}
// homography page(inches) -> frame pixels, for a pose
export function poseToH(p, f, cx, cy) {
  const { R, t } = p;
  return [f * R[0] + cx * R[6], f * R[1] + cx * R[7], f * t[0] + cx * t[2],
    f * R[3] + cy * R[6], f * R[4] + cy * R[7], f * t[1] + cy * t[2], R[6], R[7], t[2]];
}
export function HToPose(H, f, cx, cy) {
  const n = i => [(H[i] - cx * H[i + 6]) / f, (H[i + 3] - cy * H[i + 6]) / f, H[i + 6]];
  let a = n(0), b = n(1), t = n(2);
  let s = 2 / (Math.hypot(...a) + Math.hypot(...b)); if (t[2] * s < 0) s = -s;
  a = a.map(v => v * s); b = b.map(v => v * s); t = t.map(v => v * s);
  // share the orthogonality error between both axes
  const na = Math.hypot(...a), nb = Math.hypot(...b); a = a.map(v => v / na); b = b.map(v => v / nb);
  let c = a.map((v, i) => v + b[i]), d = a.map((v, i) => v - b[i]);
  const nc = Math.hypot(...c) * Math.SQRT2, nd = Math.hypot(...d) * Math.SQRT2;
  a = c.map((v, i) => v / nc + d[i] / nd); b = c.map((v, i) => v / nc - d[i] / nd);
  return { R: orthonormalise([a[0], b[0], 0, a[1], b[1], 0, a[2], b[2], 0]), t };
}

// focal length implied by a tilted view of a flat page (null when it can't be told)
export function focalFromH(H, cx, cy) {
  const g = i => [H[i] - cx * H[i + 6], H[i + 3] - cy * H[i + 6], H[i + 6]], a = g(0), b = g(1), n = Math.hypot(a[0], a[1], b[0], b[1]);
  const p = (a[0] * b[0] + a[1] * b[1]) / (n * n), q = (a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2) / (2 * n * n), u = a[2] * b[2] / (n * n), v = (a[2] ** 2 - b[2] ** 2) / (2 * n * n), w = -(p * u + q * v) / (p * p + q * q + 1e-12);
  return w > 0 ? Math.sqrt(1 / w) : null;
}

// ---------- images ----------
export function rgbaToGray(d, w, h) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 151 + d[j + 2] * 28) >> 8;
  return { d: g, w, h };
}
export function half(im) {
  const w = im.w >> 1, h = im.h >> 1, o = new Uint8Array(w * h), s = im.d, W = im.w;
  for (let y = 0; y < h; y++) for (let x = 0, a = y * 2 * W, k = y * w; x < w; x++, a += 2)
    o[k + x] = (s[a] + s[a + 1] + s[a + W] + s[a + W + 1] + 2) >> 2;
  return { d: o, w, h };
}
export function resize(im, scale) {     // bilinear, fine for scale 0.5..1
  const w = Math.round(im.w * scale), h = Math.round(im.h * scale), o = new Uint8Array(w * h);
  const sx = im.w / w, sy = im.h / h, s = im.d, W = im.w;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(im.h - 1.001, Math.max(0, (y + .5) * sy - .5)), y0 = fy | 0, v = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(im.w - 1.001, Math.max(0, (x + .5) * sx - .5)), x0 = fx | 0, u = fx - x0, i = y0 * W + x0;
      o[y * w + x] = (s[i] * (1 - u) + s[i + 1] * u) * (1 - v) + (s[i + W] * (1 - u) + s[i + W + 1] * u) * v + .5;
    }
  }
  return { d: o, w, h };
}
function blur5(im) {                    // two-pass box blur
  const { w, h, d } = im, t = new Uint16Array(w * h), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const r = y * w; let s = d[r] * 3 + d[r + 1] + d[r + 2];
    for (let x = 0; x < w; x++) { t[r + x] = s; s += d[r + Math.min(w - 1, x + 3)] - d[r + Math.max(0, x - 2)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = t[x] * 3 + t[w + x] + t[2 * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = (s + 12) / 25; s += t[Math.min(h - 1, y + 3) * w + x] - t[Math.max(0, y - 2) * w + x]; }
  }
  return { d: o, w, h };
}

// ---------- corners and descriptors ----------
const R_PATCH = 15, NANG = 36;
const PATTERN = (() => {                // 256 point pairs, rotated to 36 angles
  let s = 1234567; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const g = () => { let v; do v = Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd()) * 6.2; while (Math.abs(v) > 12.5); return v; };
  const base = []; while (base.length < 1024) {
    const a = [g(), g(), g(), g()];
    if (Math.hypot(a[0], a[1]) < 13 && Math.hypot(a[2], a[3]) < 13 && Math.hypot(a[0] - a[2], a[1] - a[3]) > 2.5) base.push(...a);
  }
  const out = [];
  for (let k = 0; k < NANG; k++) {
    const c = Math.cos(k * 2 * Math.PI / NANG), n = Math.sin(k * 2 * Math.PI / NANG), p = new Int8Array(1024);
    for (let i = 0; i < 1024; i += 2) { p[i] = Math.round(base[i] * c - base[i + 1] * n); p[i + 1] = Math.round(base[i] * n + base[i + 1] * c); }
    out.push(p);
  }
  return out;
})();
const CIRC = [[0, -3], [1, -3], [2, -2], [3, -1], [3, 0], [3, 1], [2, 2], [1, 3], [0, 3], [-1, 3], [-2, 2], [-3, 1], [-3, 0], [-3, -1], [-2, -2], [-1, -3]];

function fast(im, thr, border) {        // FAST-9 with a contrast score and 3x3 suppression
  const { d, w, h } = im, off = CIRC.map(([x, y]) => y * w + x), sc = new Uint16Array(w * h), pts = [];
  for (let y = border; y < h - border; y++) for (let x = border, i = y * w + border; x < w - border; x++, i++) {
    const c = d[i], hi = c + thr, lo = c - thr;
    const a = d[i + off[0]], b = d[i + off[8]], e = d[i + off[4]], f = d[i + off[12]];
    let br = (a > hi) + (b > hi) + (e > hi) + (f > hi), dk = (a < lo) + (b < lo) + (e < lo) + (f < lo);
    if (br < 2 && dk < 2) continue;
    let run = 0, best = 0, rd = 0, bd = 0, s = 0;
    for (let k = 0; k < 25; k++) {
      const v = d[i + off[k & 15]];
      if (v > hi) { if (++run > best) best = run; } else run = 0;
      if (v < lo) { if (++rd > bd) bd = rd; } else rd = 0;
      if (k < 16) { const q = v > c ? v - c : c - v; if (q > thr) s += q - thr; }
    }
    if (best >= 9 || bd >= 9) { sc[i] = s + 1; pts.push(i); }
  }
  const out = [];
  for (const i of pts) {
    const s = sc[i];
    if (s >= sc[i - 1] && s > sc[i + 1] && s >= sc[i - w] && s > sc[i + w] && s >= sc[i - w - 1] && s > sc[i + w + 1] && s >= sc[i - w + 1] && s > sc[i + w - 1])
      out.push([i % w, (i / w) | 0, s]);
  }
  return out;
}
function spread(pts, w, h, max) {       // keep the strongest corners in every part of the picture
  if (pts.length <= max) return pts;
  const G = 12, cell = Math.max(w, h) / G, bins = new Map();
  pts.sort((a, b) => b[2] - a[2]);
  for (const p of pts) { const k = ((p[1] / cell) | 0) * G + ((p[0] / cell) | 0); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(p); }
  const out = [], lists = [...bins.values()];
  for (let r = 0; out.length < max; r++) { let any = false; for (const l of lists) if (r < l.length) { any = true; out.push(l[r]); if (out.length >= max) break; } if (!any) break; }
  return out;
}
const UMAX = (() => { const u = []; for (let y = 0; y <= R_PATCH; y++) u.push(Math.floor(Math.sqrt(R_PATCH * R_PATCH - y * y + 1))); return u; })();
export function extract(im, perLevel = [260, 200, 150, 110, 80], step = 0.72, thr0 = 14) {
  const xs = [], ys = [], sc = [], an = [], desc = [];
  let lvl = im, scale = 1;
  for (let L = 0; L < perLevel.length; L++) {
    if (L) { lvl = resize(lvl, step); scale = im.w / lvl.w; }
    if (Math.min(lvl.w, lvl.h) < 60) break;
    let c = fast(lvl, thr0, 17);
    if (c.length < perLevel[L]) c = fast(lvl, 7, 17);
    c = spread(c, lvl.w, lvl.h, perLevel[L]);
    const b = blur5(lvl), d = lvl.d, w = lvl.w, bd = b.d;
    for (const [x, y] of c) {
      let mx = 0, my = 0; const i0 = y * w + x;
      for (let v = -R_PATCH; v <= R_PATCH; v++) { const um = UMAX[v < 0 ? -v : v]; let row = 0; for (let u = -um, i = i0 + v * w - um; u <= um; u++, i++) { mx += u * d[i]; row += d[i]; } my += v * row; }
      const ang = Math.atan2(my, mx), P = PATTERN[((Math.round(ang / (2 * Math.PI) * NANG) % NANG) + NANG) % NANG];
      const D = new Uint32Array(8);
      for (let k = 0, q = 0; k < 256; k++, q += 4) if (bd[i0 + P[q + 1] * w + P[q]] < bd[i0 + P[q + 3] * w + P[q + 2]]) D[k >> 5] |= 1 << (k & 31);
      xs.push((x + .5) * scale - .5); ys.push((y + .5) * scale - .5); sc.push(scale); an.push(ang); desc.push(D);
    }
  }
  return { n: xs.length, xs, ys, sc, an, desc };
}

// ---------- detection ----------
function homography4(s, d) {            // 4 point pairs, h22 = 1
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = s[i], [u, v] = d[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const k = A[r][c] / A[c][c]; if (k) for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j]; }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1];
}
export function fitH(src, dst, wt) {    // weighted least squares homography (page inches -> pixels)
  const n = src.length; let mu = 0, mv = 0, W = 0;
  for (let i = 0; i < n; i++) { const w = wt ? wt[i] : 1; mu += dst[i][0] * w; mv += dst[i][1] * w; W += w; }
  mu /= W; mv /= W; let s = 0; for (let i = 0; i < n; i++) s += (wt ? wt[i] : 1) * Math.hypot(dst[i][0] - mu, dst[i][1] - mv); s = W / (s + 1e-9);
  const A = new Float64Array(64), b = new Float64Array(8), J = new Float64Array(8);
  for (let i = 0; i < n; i++) {
    const w = wt ? wt[i] : 1; if (w <= 0) continue;
    const x = src[i][0] / 8, y = src[i][1] / 8, u = (dst[i][0] - mu) * s, v = (dst[i][1] - mv) * s;
    for (let k = 0; k < 2; k++) {
      const q = k ? v : u; J.fill(0); J[k * 3] = x; J[k * 3 + 1] = y; J[k * 3 + 2] = 1; J[6] = -q * x; J[7] = -q * y;
      for (let r = 0; r < 8; r++) { b[r] += w * J[r] * q; for (let c = 0; c <= r; c++) A[r * 8 + c] += w * J[r] * J[c]; }
    }
  }
  const h = solveSym(A, b, 8); if (!h) return null;
  const H = [h[0] / 8, h[1] / 8, h[2], h[3] / 8, h[4] / 8, h[5], h[6] / 8, h[7] / 8, 1];
  return mul3([1 / s, 0, mu, 0, 1 / s, mv, 0, 0, 1], H);
}
const pc = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

export class FeatureDB {                // trained descriptors for one side of the menu
  constructor(n, x, y, scale, ang, desc) { Object.assign(this, { n, x, y, scale, ang, desc }); }
  static parse(buf) {                   // "TKF1", sides, then per side: n, records of 40 bytes
    const v = new DataView(buf); let o = 4; const sides = v.getUint32(o, true); o += 4; const out = [];
    for (let s = 0; s < sides; s++) {
      const n = v.getUint32(o, true); o += 4;
      const x = new Float32Array(n), y = new Float32Array(n), sc = new Float32Array(n), an = new Float32Array(n), de = new Uint32Array(n * 8);
      for (let i = 0; i < n; i++, o += 40) {
        x[i] = v.getInt16(o, true) / 1000; y[i] = v.getInt16(o + 2, true) / 1000; sc[i] = v.getUint16(o + 4, true) / 100; an[i] = v.getInt16(o + 6, true) / 10000;
        for (let k = 0; k < 8; k++) de[i * 8 + k] = v.getUint32(o + 8 + k * 4, true);
      }
      out.push(new FeatureDB(n, x, y, sc, an, de));
    }
    return out;
  }
}
export function matchDB(F, db, maxD = 72) {
  const M = [], D = db.desc, X = db.x, Y = db.y;
  for (let i = 0; i < F.n; i++) {
    const q = F.desc[i], q0 = q[0], q1 = q[1], q2 = q[2], q3 = q[3], q4 = q[4], q5 = q[5], q6 = q[6], q7 = q[7];
    let b1 = 999, b2 = 999, j1 = -1;
    for (let j = 0, k = 0; j < db.n; j++, k += 8) {
      let s = pc(D[k] ^ q0) + pc(D[k + 1] ^ q1) + pc(D[k + 2] ^ q2);
      if (s > 40 || s >= b2) continue;
      s += pc(D[k + 3] ^ q3) + pc(D[k + 4] ^ q4); if (s >= b2) continue;
      s += pc(D[k + 5] ^ q5) + pc(D[k + 6] ^ q6) + pc(D[k + 7] ^ q7);
      if (s < b2) {
        const same = j1 >= 0 && Math.abs(X[j] - X[j1]) + Math.abs(Y[j] - Y[j1]) < .25;
        if (s < b1) { if (!same) b2 = b1; b1 = s; j1 = j; } else if (!same) b2 = s;
      }
    }
    if (j1 >= 0 && b1 < maxD && b1 < b2 * .86) M.push([i, j1, b1 / b2]);
  }
  return M.sort((a, b) => a[2] - b[2]);
}
function plausible(H, w, h) {           // page must be convex, unmirrored and a sensible size
  const q = [[-8.5, 5.5], [8.5, 5.5], [8.5, -5.5], [-8.5, -5.5]].map(([x, y]) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z, z]; });
  if (!q.every(p => p[2] * q[0][2] > 0)) return false;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (cr <= 0) return false; area += a[0] * b[1] - a[1] * b[0];
  }
  return area / 2 > w * h * .015 && area / 2 < w * h * 400;
}
export function ransac(F, db, M, w, h, seed = 7) {
  if (M.length < 8) return null;
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const src = M.map(m => [db.x[m[1]], db.y[m[1]]]), dst = M.map(m => [F.xs[m[0]], F.ys[m[0]]]);
  const tol = M.map(m => Math.min(9, 2.5 * F.sc[m[0]] + 1)), rot = M.map(m => { let a = F.an[m[0]] - db.ang[m[1]]; return Math.atan2(Math.sin(a), Math.cos(a)); });
  const n = M.length; let best = null, bc = 0;
  for (let it = 0, lim = 900; it < lim; it++) {
    const pool = Math.min(n, 12 + (it >> 2)), id = [(rnd() * pool) | 0]; let tries = 0;
    while (id.length < 4 && tries++ < 40) {               // samples must agree on the page's rotation
      const k = (rnd() * pool) | 0; if (id.includes(k)) continue;
      let da = Math.abs(rot[k] - rot[id[0]]); if (da > Math.PI) da = 2 * Math.PI - da; if (da > .9) continue;
      if (id.some(j => Math.hypot(src[j][0] - src[k][0], src[j][1] - src[k][1]) < .5)) continue; id.push(k);
    }
    if (id.length < 4) continue;
    const H = homography4(id.map(k => src[k]), id.map(k => dst[k])); if (!H || !plausible(H, w, h)) continue;
    let c = 0; for (let k = 0; k < n; k++) { const [x, y] = src[k], z = H[6] * x + H[7] * y + H[8]; const e = Math.hypot((H[0] * x + H[1] * y + H[2]) / z - dst[k][0], (H[3] * x + H[4] * y + H[5]) / z - dst[k][1]); if (e < tol[k]) c++; }
    if (c > bc) { bc = c; best = H; const p = Math.pow(c / n, 4); lim = Math.min(lim, 60 + Math.log(.005) / Math.log(1 - p + 1e-9)); }
  }
  if (!best || bc < 7) return null;
  for (let r = 0; r < 4; r++) {
    const S = [], D = []; for (let k = 0; k < n; k++) { const [x, y] = src[k], z = best[6] * x + best[7] * y + best[8]; if (Math.hypot((best[0] * x + best[1] * y + best[2]) / z - dst[k][0], (best[3] * x + best[4] * y + best[5]) / z - dst[k][1]) < tol[k]) { S.push(src[k]); D.push(dst[k]); } }
    if (S.length < 7) return null; bc = S.length; const H = fitH(S, D); if (!H || !plausible(H, w, h)) break; best = H;
  }
  return { H: best, inliers: bc, matches: n };
}

// ---------- reference page used for tracking ----------
export class Reference {
  constructor(gray) {                   // 1700 x 1100 grey picture of the flat page
    this.lv = [gray]; for (let i = 0; i < 4; i++) this.lv.push(half(this.lv[i]));
    this.pts = this.lv.map((im, L) => Reference.pick(im, [700, 420, 200, 90, 40][L], [26, 20, 15, 11, 9][L]));
  }
  static pick(im, max, gap) {           // well spread points whose texture pins down both directions
    const { d, w, h } = im, r = 4, c = [];
    const xx = new Float32Array(w * h), yy = new Float32Array(w * h), xy = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) { const a = d[i + 1] - d[i - 1], b = d[i + w] - d[i - w]; xx[i] = a * a; yy[i] = b * b; xy[i] = a * b; }
    for (let y = 8; y < h - 8; y += 3) for (let x = 8; x < w - 8; x += 3) {
      let a = 0, b = 0, m = 0; for (let v = -r; v <= r; v++) for (let u = -r, i = (y + v) * w + x - r; u <= r; u++, i++) { a += xx[i]; b += yy[i]; m += xy[i]; }
      const e = (a + b) / 2 - Math.sqrt((a - b) * (a - b) / 4 + m * m); if (e > 3000) c.push([x, y, e]);
    }
    c.sort((a, b) => b[2] - a[2]);
    const G = Math.ceil(w / gap) + 1, used = new Map(), out = [];
    for (const p of c) {
      const gx = (p[0] / gap) | 0, gy = (p[1] / gap) | 0; let ok = true;
      for (let v = -1; v <= 1 && ok; v++) for (let u = -1; u <= 1; u++) { const q = used.get((gy + v) * G + gx + u); if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) < gap) { ok = false; break; } }
      if (ok) { used.set(gy * G + gx, p); out.push(p); if (out.length >= max) break; }
    }
    const s = im.w / PAGE_W;            // to inches
    return out.map(p => [(p[0] + .5) / s - PAGE_W / 2, PAGE_H / 2 - (p[1] + .5) / s]);
  }
}

// ---------- tracker ----------
const PR = 4, PN = (2 * PR + 1) ** 2;   // 9x9 patches
export class MenuTracker {
  constructor(refs, dbs, opt = {}) {
    this.refs = refs; this.dbs = dbs; this.fRatio = opt.fRatio || .80; this.reset();
    this.nCoarse = opt.nCoarse || 60; this.nFine = opt.nFine || 170;
    this.fInfo = 1 / (.10 * .10);       // how sure we are of the lens (log focal length)
    this.fLog = Math.log(this.fRatio); this.stats = {};
  }
  reset() { this.side = -1; this.pose = null; this.prev = null; this.bad = 0; this.age = 0; this.sm = null; this.nextSide = 0; }
  get f() { return Math.exp(this.fLog) * Math.max(this.w, this.h); }

  // frame: {d,w,h} grey, about 640 px on the long side. t in seconds.
  process(frame, t) {
    const cw = frame.w, ch = frame.h; this.w = cw; this.h = ch; this.cx = (cw - 1) / 2; this.cy = (ch - 1) / 2;
    const f1 = half(frame), f2 = half(f1), pyr = [frame, f1, f2];
    if (this.side >= 0) {
      const dt = this.prevT ? Math.min(.2, t - this.prevT) : 0, start = this.predict(dt);
      let r = this.align(pyr, this.side, start, true);
      if (!r.ok && dt) { const r2 = this.align(pyr, this.side, this.pose, true); if (r2.ok) r = r2; }
      if (r.ok) { this.bad = 0; this.accept(r, t); return this.result(r); }
      if (++this.bad <= 3) { this.vel = null; return { side: this.side, hold: true, pose: this.sm || this.pose, f: this.f, w: cw, h: ch, q: r.q }; }
      const s = this.side; this.reset(); this.nextSide = s;
    }
    const d = this.detect(frame, pyr); if (!d) return { side: -1, w: cw, h: ch };
    this.side = d.side; this.vel = null; this.sm = null; this.age = 0; this.accept(d.r, t); return this.result(d.r);
  }
  result(r) { return { side: this.side, pose: this.sm, raw: this.pose, f: this.f, w: this.w, h: this.h, q: r.q, n: r.n, rms: r.rms }; }

  detect(frame, pyr) {
    const F = extract(frame); let best = null; this.stats.feat = F.n; this.stats.cand = [];
    for (let k = 0; k < this.dbs.length; k++) {
      const s = (this.nextSide + k) % this.dbs.length, M = matchDB(F, this.dbs[s]), R = ransac(F, this.dbs[s], M, frame.w, frame.h);
      this.stats.cand.push([s, M.length, R ? R.inliers : 0]);
      if (R && (!best || R.inliers > best.R.inliers)) best = { side: s, R };
    }
    if (!best) return null;
    // Try the lens we believe in, then the one this view implies, and keep whichever fits the page better.
    const known = this.fLog, tryLens = lg => { this.fLog = lg; let r = this.align(pyr, best.side, HToPose(best.R.H, this.f, this.cx, this.cy), true); if (r.pose) { const r2 = this.align(pyr, best.side, r.pose, false); if (r2.q >= r.q) r = r2; } return r; };
    let r = tryLens(known);
    if (r.q < .8) {
      const guess = focalFromH(best.R.H, this.cx, this.cy), M = Math.max(frame.w, frame.h), list = guess ? [guess / M, guess / M * 1.15, guess / M * .87] : []; let lg = known;
      for (const v of [...list, .55, 1.05]) if (v > .4 && v < 2.2) { const r2 = tryLens(Math.log(v)); if (r2.q > r.q + .08) { r = r2; lg = Math.log(v); } if (r.q > .8) break; }
      this.fLog = lg; if (lg !== known) this.fInfo = Math.min(this.fInfo, 1 / (.15 * .15));
    }
    this.stats.verify = r.q;
    return r.ok && r.q > (best.R.inliers > 24 ? .42 : .5) ? { side: best.side, r, inliers: best.R.inliers } : null;
  }

  predict(dt) {
    if (!this.vel || !dt) return this.pose;
    const k = Math.min(dt, .07) * .85, R = mul3(rodrigues(this.vel.w.map(v => v * k)), this.pose.R);
    return { R, t: this.pose.t.map((v, i) => v + this.vel.t[i] * k) };
  }

  // Choose reference points that are visible, then match and fit, coarse to fine.
  align(pyr, side, pose, wide) {
    const coarse = this.pass(pyr[2], 4, side, pose, wide ? 6 : 3, this.nCoarse, false); let p = pose;
    if (coarse.pose && coarse.q > .35) p = coarse.pose;
    const mid = this.pass(pyr[1], 2, side, p, 3, 80, false); if (mid.pose && mid.q > .35) p = mid.pose;
    const a = this.pass(pyr[0], 1, side, p, 3, this.nFine, true); if (!a.pose) return { ok: false, q: a.q || 0 };
    // very blurred frames only match at half size
    if (a.q < .38 && mid.pose && mid.q > .6 && mid.n > 22) return { ok: true, pose: mid.pose, q: mid.q * .8, n: mid.n, rms: mid.rms * 2, soft: true };
    return { ok: a.q > .38 && a.n >= 14, pose: a.pose, q: a.q, n: a.n, rms: a.rms, obs: a.obs };
  }

  pass(img, div, side, pose, rad, want, sub) {
    const f = this.f / div, cx = (this.cx + .5) / div - .5, cy = (this.cy + .5) / div - .5, ref = this.refs[side];
    const H = poseToH(pose, f, cx, cy), W = img.w, Hh = img.h, D = img.d, m = PR + rad + 2;
    // scale of the page in this image picks the reference level
    const jac = (x, y) => {
      const z = 1 / (H[6] * x + H[7] * y + H[8]), u = (H[0] * x + H[1] * y + H[2]) * z, v = (H[3] * x + H[4] * y + H[5]) * z;
      return [u, v, (H[0] - u * H[6]) * z, (H[1] - u * H[7]) * z, (H[3] - v * H[6]) * z, (H[4] - v * H[7]) * z, z];
    };
    let ppi = [], vis = [];
    for (const p of ref.pts[3]) { const j = jac(p[0], p[1]); if (j[6] > 0 && j[0] > 0 && j[1] > 0 && j[0] < W && j[1] < Hh) ppi.push(Math.sqrt(Math.abs(j[2] * j[5] - j[3] * j[4]))); }
    if (ppi.length < 2) { const j = jac(0, 0); ppi = [Math.sqrt(Math.abs(j[2] * j[5] - j[3] * j[4]))]; }
    ppi.sort((a, b) => a - b); const s = ppi[ppi.length >> 1]; if (!(s > 0)) return { q: 0 };
    const L = Math.max(0, Math.min(4, Math.round(Math.log2(REF_PPI / s)))), rim = ref.lv[L], rs = rim.w / PAGE_W;
    for (let l = L; l <= Math.min(4, L + 1); l++) for (const p of ref.pts[l]) {
      const j = jac(p[0], p[1]); if (j[6] > 0 && j[0] > m && j[1] > m && j[0] < W - m - 1 && j[1] < Hh - m - 1) vis.push([p[0], p[1], j]);
    }
    if (vis.length < 8) return { q: 0 };
    if (vis.length > want) { const st = vis.length / want, o = []; for (let i = 0; i < want; i++) o.push(vis[(i * st) | 0]); vis = o; }
    const patch = new Float32Array(PN), src = [], dst = [], sc = [], side2 = 2 * rad + 1, map = new Float32Array(side2 * side2);
    let tried = 0;
    for (const [px, py, j] of vis) {
      // warp the reference patch into this view
      const det = j[2] * j[5] - j[3] * j[4]; if (Math.abs(det) < 1e-6) continue;
      const a = j[5] / det, b = -j[3] / det, c = -j[4] / det, d = j[2] / det;
      const X0 = (px + PAGE_W / 2) * rs - .5, Y0 = (PAGE_H / 2 - py) * rs - .5;
      const u0 = Math.round(j[0]), v0 = Math.round(j[1]), du = u0 - j[0], dv = v0 - j[1];
      let mean = 0, k = 0, bad = false;
      for (let y = -PR; y <= PR && !bad; y++) for (let x = -PR; x <= PR; x++, k++) {
        const U = x + du, V = y + dv, X = X0 + (a * U + b * V) * rs, Y = Y0 - (c * U + d * V) * rs, xi = X | 0, yi = Y | 0;
        if (X < 0 || Y < 0 || xi >= rim.w - 1 || yi >= rim.h - 1) { bad = true; break; }
        const q = yi * rim.w + xi, fx = X - xi, fy = Y - yi, r = rim.d;
        mean += patch[k] = (r[q] * (1 - fx) + r[q + 1] * fx) * (1 - fy) + (r[q + rim.w] * (1 - fx) + r[q + rim.w + 1] * fx) * fy;
      }
      if (bad) continue;
      mean /= PN; let n0 = 0; for (k = 0; k < PN; k++) { patch[k] -= mean; n0 += patch[k] * patch[k]; } if (n0 < PN * 14) continue; n0 = 1 / Math.sqrt(n0);
      tried++; let bs = -2, bi = 0;
      for (let y = -rad, g = 0; y <= rad; y++) for (let x = -rad; x <= rad; x++, g++) {
        let sI = 0, sII = 0, sIP = 0; k = 0;
        for (let v = -PR; v <= PR; v++) for (let u = -PR, i = (v0 + y + v) * W + u0 + x - PR; u <= PR; u++, i++, k++) { const I = D[i]; sI += I; sII += I * I; sIP += I * patch[k]; }
        const va = sII - sI * sI / PN, q = va > PN * 1.5 ? sIP * n0 / Math.sqrt(va) : 0; map[g] = q; if (q > bs) { bs = q; bi = g; }
      }
      if (bs < .55) continue;
      let x = bi % side2, y = (bi / side2) | 0, ox = 0, oy = 0;
      if (x > 0 && y > 0 && x < side2 - 1 && y < side2 - 1) {
        const c0 = map[bi], l = map[bi - 1], r = map[bi + 1], t = map[bi - side2], o = map[bi + side2];
        ox = (l - r) / (2 * (l + r - 2 * c0) - 1e-9); oy = (t - o) / (2 * (t + o - 2 * c0) - 1e-9); ox = Math.max(-.6, Math.min(.6, ox)); oy = Math.max(-.6, Math.min(.6, oy));
      } else if (sub) { if (bs < .8) continue; }
      // where the page point itself lands (the patch was centred on the rounded pixel)
      src.push([px, py]); dst.push([u0 + x - rad + ox - du, v0 + y - rad + oy - dv]); sc.push(bs);
    }
    if (src.length < 8) return { q: 0, n: src.length };
    const fit = this.fitPose(src, dst, sc, pose, f, cx, cy, sub ? .8 : 1.1);
    return { pose: fit.pose, n: fit.n, q: fit.n / Math.max(12, tried), rms: fit.rms, obs: sub ? { src, dst, w: fit.w, f, cx, cy, div } : null };
  }

  fitPose(src, dst, sc, pose, f, cx, cy, sig) {   // robust Gauss-Newton on the 6-degree pose
    let R = pose.R, t = pose.t; const n = src.length, w = new Float64Array(n), e = new Float64Array(n);
    const err = () => { for (let i = 0; i < n; i++) { const [x, y] = src[i], X = R[0] * x + R[1] * y + t[0], Y = R[3] * x + R[4] * y + t[1], Z = R[6] * x + R[7] * y + t[2]; e[i] = Math.hypot(f * X / Z + cx - dst[i][0], f * Y / Z + cy - dst[i][1]); } };
    err(); let s = [...e].sort((a, b) => a - b)[n >> 1] * 1.6 + sig;
    for (let it = 0; it < 12; it++) {
      const A = new Float64Array(36), b = new Float64Array(6), J = new Float64Array(6);
      for (let i = 0; i < n; i++) {
        const q = e[i] / (s * 2.2), wi = q < 1 ? (1 - q * q) ** 2 * sc[i] * sc[i] : 0; w[i] = wi; if (!wi) continue;
        const [x, y] = src[i], X = R[0] * x + R[1] * y, Y = R[3] * x + R[4] * y, Zr = R[6] * x + R[7] * y, Xc = X + t[0], Yc = Y + t[1], Z = Zr + t[2], iz = 1 / Z;
        for (let k = 0; k < 2; k++) {
          const r = k ? dst[i][1] - (f * Yc * iz + cy) : dst[i][0] - (f * Xc * iz + cx), g = k ? Yc * iz : Xc * iz;
          // d(point)/d(omega) = omega x (R p), about the page centre
          const gx = k ? 0 : f * iz, gy = k ? f * iz : 0, gz = -f * iz * g;
          J[0] = gz * Y - gy * Zr; J[1] = gx * Zr - gz * X; J[2] = gy * X - gx * Y; J[3] = gx; J[4] = gy; J[5] = gz;
          for (let r1 = 0; r1 < 6; r1++) { b[r1] += wi * J[r1] * r; for (let c = 0; c <= r1; c++) A[r1 * 6 + c] += wi * J[r1] * J[c]; }
        }
      }
      for (let i = 0; i < 6; i++) A[i * 7] *= 1 + 1e-6;
      const d = solveSym(A, b, 6); if (!d) break;
      R = orthonormalise(mul3(rodrigues(d), R)); t = [t[0] + d[3], t[1] + d[4], t[2] + d[5]]; err();
      const lim = it < 3 ? sig * 1.6 : sig; s = Math.max(lim, Math.min(s, [...e].sort((a, b) => a - b)[n >> 1] * 1.6 + sig * .5));
      if (it > 4 && Math.hypot(...d) < 1e-5) break;
    }
    let c = 0, rr = 0; for (let i = 0; i < n; i++) if (e[i] < sig * 2.5) { c++; rr += e[i] * e[i]; }
    return { pose: t[2] > 0 && R[8] !== undefined ? { R, t } : null, n: c, rms: Math.sqrt(rr / Math.max(1, c)), w };
  }

  // Learn the lens: how much would a different focal length improve this fit?
  learnLens(obs) {
    const { src, dst, w, f, cx, cy } = obs, { R, t } = this.pose, A = new Float64Array(36), B = new Float64Array(6); let ff = 0, gf = 0; const g6 = new Float64Array(6), J = new Float64Array(6);
    for (let i = 0; i < src.length; i++) {
      if (!w[i]) continue; const [x, y] = src[i], X = R[0] * x + R[1] * y, Y = R[3] * x + R[4] * y, Zr = R[6] * x + R[7] * y, Xc = X + t[0], Yc = Y + t[1], iz = 1 / (Zr + t[2]);
      for (let k = 0; k < 2; k++) {
        const g = k ? Yc * iz : Xc * iz, gx = k ? 0 : f * iz, gy = k ? f * iz : 0, gz = -f * iz * g, Jf = f * g, r = dst[i][k] - (f * g + (k ? cy : cx));
        J[0] = gz * Y - gy * Zr; J[1] = gx * Zr - gz * X; J[2] = gy * X - gx * Y; J[3] = gx; J[4] = gy; J[5] = gz;
        ff += w[i] * Jf * Jf; gf += w[i] * Jf * r;
        for (let a = 0; a < 6; a++) { B[a] += w[i] * J[a] * Jf; g6[a] += w[i] * J[a] * r; for (let c = 0; c <= a; c++) A[a * 6 + c] += w[i] * J[a] * J[c]; }
      }
    }
    const x = solveSym(A.slice(), B, 6); if (!x) return; let info = ff, grad = gf; for (let a = 0; a < 6; a++) { info -= B[a] * x[a]; grad -= g6[a] * x[a]; }
    if (info <= 0) return; const s2 = 9; info /= s2; grad /= s2;      // 3 px noise: paper is never truly flat
    const k = this.fInfo + info, step = Math.max(-.03, Math.min(.03, grad / k)); this.fLog = Math.min(Math.log(2.2), Math.max(Math.log(.4), this.fLog + step)); this.fInfo = Math.min(k, 4000);
  }

  accept(r, t) {
    const old = this.pose, dt = this.prevT ? t - this.prevT : 0;
    if (old && dt > .001 && dt < .2 && this.age) {
      const w = logRot(mul3(r.pose.R, [old.R[0], old.R[3], old.R[6], old.R[1], old.R[4], old.R[7], old.R[2], old.R[5], old.R[8]])).map(v => v / dt), v = r.pose.t.map((a, i) => (a - old.t[i]) / dt);
      this.vel = this.vel ? { w: w.map((a, i) => a * .7 + this.vel.w[i] * .3), t: v.map((a, i) => a * .7 + this.vel.t[i] * .3) } : { w, t: v };
    }
    this.pose = r.pose; this.prevT = t; this.age++; if (r.obs && r.q > .55) this.learnLens(r.obs);
    // Hold still when the phone is still, follow at once when it moves.
    if (!this.sm || dt > .25 || dt <= 0) { this.sm = r.pose; return; }
    const S = this.sm, dR = logRot(mul3(r.pose.R, [S.R[0], S.R[3], S.R[6], S.R[1], S.R[4], S.R[7], S.R[2], S.R[5], S.R[8]])), dT = r.pose.t.map((a, i) => a - S.t[i]);
    const px = this.f / S.t[2], move = Math.hypot(Math.hypot(dT[0], dT[1]) * px, dT[2] * px * .35, Math.hypot(...dR) * px * 3);
    const kf = r.soft ? .5 : Math.min(1, .22 + (move / 1.6) ** 2 * .78), a = 1 - Math.pow(1 - Math.min(.995, kf), Math.max(.3, dt * 30));
    this.sm = { R: orthonormalise(mul3(rodrigues(dR.map(v => v * a)), S.R)), t: S.t.map((v, i) => v + dT[i] * a) };
  }
}

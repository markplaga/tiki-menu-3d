import * as T from './vendor/three.module.min.js';
import { Scene } from './scene.js';
import { mul3, rodrigues, logRot, rgbaToGray } from './tracker.js';
import { REF_A, REF_B, FEATURES } from './menu-data.js';
import { PHOTO_A, PHOTO_B } from './photos.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src; });
const pixels = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); return x.getImageData(0, 0, w, h); };

// ---------- 3D ----------
const view = $('view'); let renderer, scene;
try { renderer = new T.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' }); scene = new Scene(renderer, { low: Math.min(screen.width, screen.height) < 500 }); }
catch (e) { say('This browser could not start 3D graphics. Try Safari or Chrome with everything else closed.', true); throw e; }
let ratio = Math.min(devicePixelRatio || 1, 2), W = 0, H = 0;
function size() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); }
addEventListener('resize', size); size();

// ---------- tracker, in a worker when the browser allows it ----------
const waiting = new Map(); let post = null, nextId = 1, inbox = () => {};
async function startTracker() {
  const [a, b] = await Promise.all([load(REF_A), load(REF_B)]), refs = [a, b].map(i => { const p = pixels(i, i.width, i.height); return rgbaToGray(p.data, p.width, p.height); });
  const s = atob(FEATURES), f = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) f[i] = s.charCodeAt(i);
  const init = { type: 'init', refs, features: f.buffer }, got = m => { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } else if (m.type === 'live') inbox(m); };
  try {
    await new Promise((ok, no) => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), late = setTimeout(() => no(new Error('slow')), 6000); w.onerror = e => { clearTimeout(late); no(e); }; w.onmessage = e => { if (e.data.type === 'ready') { clearTimeout(late); w.onmessage = e => got(e.data); post = (m, tr) => w.postMessage(m, tr || []); ok(); } }; w.postMessage(init); });
  } catch (e) {
    const { createTracker } = await import('./track-host.js'), h = createTracker(init); post = m => setTimeout(() => got(h.handle(m).msg), 0);
  }
}
const ask = m => new Promise(ok => { m.id = nextId++; waiting.set(m.id, ok); post(m, [m.buf]); });

// ---------- shared state ----------
let mode = 'idle', tex = null, shown = null, level = 1, tint = [1, 1, 1];
function picture(src) {                 // the picture everything is drawn over
  if (tex && tex.image.width === src.width && tex.image.height === src.height) { tex.image = src; tex.needsUpdate = true; return; }
  if (tex) tex.dispose(); tex = new T.Texture(src); tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = T.LinearFilter; tex.colorSpace = T.NoColorSpace; tex.needsUpdate = true;
}
function light(mean, dt) {              // match the room: dim bar, dimmer drinks
  const l = (mean[0] * .3 + mean[1] * .59 + mean[2] * .11) || 1, want = clamp(.58 + l / 255 * .85, .66, 1.12); level = lerp(level, want, dt); tint = tint.map((v, i) => lerp(v, clamp(1 + (mean[i] / l - 1) * .28, .82, 1.18), dt)); scene.setLight(level, tint);
}

// ---------- still photo: find the menu, then fly around it ----------
const orbit = { az: 0, tilt: .62, dist: 16, x: 0, y: 0, free: 0 }; let fly = null;
const slopes = (f, w, h, asp) => { const fa = w / h, vw = asp > fa ? w : h * asp, vh = asp > fa ? w / asp : h; return [vw / 2 / f, vh / 2 / f]; };
const roomSlopes = asp => asp > 1 ? [.40 * asp, .40] : [.52 * asp + .02, .52 + .02 / asp];
function orbitView(asp) {
  const R = mul3(rodrigues([-orbit.tilt, 0, 0]), mul3([1, 0, 0, 0, -1, 0, 0, 0, -1], rodrigues([0, 0, -orbit.az]))), [sx, sy] = roomSlopes(asp);
  return { R, p: [orbit.x, orbit.y], d: orbit.dist, sx, sy };
}
const homeDist = asp => { const [sx, sy] = roomSlopes(asp); return clamp(Math.max(8.7 / sx * .9, 5.4 / sy * 1.12), 13, asp < .8 ? 16 : 26); };
let photoRun = 0;
async function showPhoto(src, label) {
  if (!post) return say('Still pouring the drinks. Try again in a moment.');
  const run = ++photoRun; stopCamera(false); say('Looking for the menu…'); const k = Math.min(1, 2016 / Math.max(src.width, src.height)), full = document.createElement('canvas'); full.width = Math.round(src.width * k); full.height = Math.round(src.height * k); full.getContext('2d').drawImage(src, 0, 0, full.width, full.height);
  const s = 640 / Math.max(full.width, full.height), w = Math.round(full.width * s), h = Math.round(full.height * s), px = pixels(full, w, h), m = await ask({ type: 'still', w, h, buf: px.data.buffer }); if (run !== photoRun) return;
  if (m.side < 0) { say('No menu found in that picture. Fill the frame with one whole side, without glare.', true); if (mode === 'idle') ui('photo'); return; }
  picture(full); scene.setSide(-1); scene.sides.forEach(q => { q.amt = 0; q.root.visible = false; }); scene.setBackground(tex, true); level = 0; light(m.mean, 1); mode = 'photo'; ui('photo'); mark(m.side, label);
  scene.liveView(m.pose, m.f, w, h, W / H); const R = m.pose.R, t = m.pose.t, z = t[2], c = [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])], g = -c[2] / R[8], p = [c[0] + R[6] * g, c[1] + R[7] * g];
  Object.assign(orbit, { az: 0, tilt: W < H ? .48 : .62, dist: homeDist(W / H), x: 0, y: W < H ? -.3 : .1, free: 0 }); fly = { from: { R, p, d: g }, f: m.f, w, h, t: 0 }; scene.setSide(m.side); say('');
}
function photoStep(dt, now) {
  const asp = W / H; if (!calm && !orbit.free && !fly) { orbit.az = .30 * Math.sin((now - orbit.t0) * .33); orbit.x = (asp < .8 ? 3.6 : .8) * Math.sin((now - orbit.t0) * .21); }
  let o = orbitView(asp);
  if (fly) { fly.t += dt / 1.9; const u = clamp((fly.t - .28) / .72, 0, 1), e = u * u * u * (u * (u * 6 - 15) + 10), a = fly.from, [sx, sy] = slopes(fly.f, fly.w, fly.h, asp), D = mul3(o.R, [a.R[0], a.R[3], a.R[6], a.R[1], a.R[4], a.R[7], a.R[2], a.R[5], a.R[8]]); o = { R: mul3(rodrigues(logRot(D).map(v => v * e)), a.R), p: a.p.map((v, i) => lerp(v, o.p[i], e)), d: lerp(a.d, o.d, e), sx: lerp(sx, o.sx, e), sy: lerp(sy, o.sy, e) }; if (u >= 1) { fly = null; orbit.t0 = now; } }
  const { R, p, d } = o; scene.setView(R, [-(R[0] * p[0] + R[1] * p[1]), -(R[3] * p[0] + R[4] * p[1]), d - (R[6] * p[0] + R[7] * p[1])], -o.sx, o.sx, -o.sy, o.sy);
}

// ---------- live camera or a recorded video ----------
const video = $('video'), grab = document.createElement('canvas'); let hold = document.createElement('canvas'), other = document.createElement('canvas'), stream = null, busy = false, lastTime = -1, sawAt = 0, liveUrl = null, wasSide = -1, sentAt = 0, spare = null;
async function startCamera() {
  if (!post) return say('Still pouring the drinks. Try again in a moment.');
  if (!navigator.mediaDevices?.getUserMedia) return say('This page has no camera access here. Open it in Safari, or use “My photo or video”.', true);
  say('Starting the camera…');
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch (e) { return say(e.name === 'NotFoundError' ? 'No camera found on this device.' : 'The camera was not allowed here. The Claude app can’t share it with this page, so open the page in Safari. If you just tapped Allow, tap the button once more. A photo or video works anywhere.', true); }
  video.removeAttribute('src'); video.srcObject = stream; stream.getVideoTracks()[0].addEventListener('ended', () => mode === 'live' && stopCamera(true)); await goLive();
}
async function goLive() { photoRun++; fly = null; try { await video.play(); } catch (e) { say('Tap the picture to start the video.'); view.addEventListener('pointerup', () => video.play(), { once: true }); } post({ type: 'reset' }); busy = false; lastTime = -1; shown = null; wasSide = -1; scene.setSide(-1); mode = 'live'; ui('live'); say(''); }
function stopCamera(back) { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.pause(); video.srcObject = null; if (liveUrl) { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(liveUrl); liveUrl = null; } if (mode === 'live') { mode = 'idle'; shown = null; if (back) demo(0); } }
document.addEventListener('visibilitychange', () => { if (mode !== 'live' || document.hidden) return; if (stream && stream.getVideoTracks()[0].readyState === 'ended') startCamera(); else video.play().catch(() => {}); });
function feed(now) {                    // send one frame; its picture is shown together with its answer, so nothing swims
  if (busy && now - sentAt > 3) busy = false; const vw = video.videoWidth, vh = video.videoHeight; if (!vw || video.readyState < 2 || video.currentTime === lastTime) return; const k = Math.min(1, 1280 / Math.max(vw, vh)), fw = Math.round(vw * k), fh = Math.round(vh * k);
  if (busy) { if (wasSide < 0) { lastTime = video.currentTime; drawTo(grab, fw, fh); picture(grab); scene.bg.visible = true; scene.setBackground(tex, false); scene.crop(fw, fh, W / H); } return; }
  lastTime = video.currentTime; drawTo(hold, fw, fh); const s = 640 / Math.max(fw, fh), w = Math.round(fw * s), h = Math.round(fh * s), px = small(w, h); busy = true; sentAt = now; post({ type: 'live', t: now, w, h, buf: px.data.buffer }, [px.data.buffer]);
}
const drawTo = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.getContext('2d').drawImage(video, 0, 0, w, h); };
let sc = null; const small = (w, h) => { if (!sc || sc.canvas.width !== w || sc.canvas.height !== h) { const c = document.createElement('canvas'); c.width = w; c.height = h; sc = c.getContext('2d', { willReadFrequently: true }); } sc.drawImage(hold, 0, 0, w, h); return sc.getImageData(0, 0, w, h); };
inbox = m => {
  busy = false; if (mode !== 'live') return; light(m.mean, .06);
  if (m.side >= 0 || wasSide >= 0 || !tex) { picture(hold); [hold, other] = [other, hold]; scene.setBackground(tex, false); } wasSide = m.side;     // this picture and this pose belong together
  if (m.side >= 0 && m.pose) { sawAt = performance.now() / 1000; if (!shown || shown.side !== m.side) mark(m.side); shown = m; scene.setSide(m.side); $('aim').hidden = true; } else if (shown && performance.now() / 1000 - sawAt > .25) { scene.setSide(-1); if (performance.now() / 1000 - sawAt > .8) { shown = null; $('aim').hidden = false; } }
};
function liveStep() { if (shown) scene.liveView(shown.pose, shown.f, shown.w, shown.h, W / H); else if (tex) scene.crop(tex.image.width, tex.image.height, W / H); }

// ---------- loop ----------
let last = performance.now() / 1000, slow = 0, frames = 0;
function frame() {
  requestAnimationFrame(frame); const now = performance.now() / 1000, dt = Math.min(.05, now - last), raw = now - last; last = now; if (document.hidden) return;
  if (mode === 'live') { feed(now); liveStep(); } else if (mode === 'photo') photoStep(dt, now); else return;
  scene.step(dt); scene.render();
  if (++frames > 60) { slow = lerp(slow, raw > .038 ? 1 : 0, .02); if (slow > .55 && ratio > 1) { ratio = Math.max(1, ratio - .35); slow = 0; frames = 0; size(); } }      // keep phones smooth
}

// ---------- hands ----------
const touch = new Map(); let moved = 0, pinch = 0;
view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) moved = 0; pinch = 0; });
view.addEventListener('pointermove', e => {
  const o = touch.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; touch.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.hypot(dx, dy); if (mode !== 'photo' || moved < 8) return; orbit.free = 1; if (fly) { fly = null; }
  const u = orbit.dist * roomSlopes(W / H)[0] * 2 / W;
  if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) orbit.dist = clamp(orbit.dist * pinch / d, 4.5, 30); pinch = d; pan(dx * u / 2, dy * u / 2); }
  else if (e.buttons === 2 || e.shiftKey) pan(dx * u, dy * u); else { orbit.az -= dx * .006; orbit.tilt = clamp(orbit.tilt - dy * .005, 0, 1.22); }
});
const pan = (x, y) => { const c = Math.cos(orbit.az), s = Math.sin(orbit.az); orbit.x = clamp(orbit.x - x * c - y * s, -8.5, 8.5); orbit.y = clamp(orbit.y - x * s + y * c, -5.5, 5.5); };
const lift = e => { touch.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && moved < 8 && !touch.size) { const n = scene.tap(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); if (n) toast(n); } };
view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift); view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'photo') { fly = null; orbit.free = 1; orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * .0012), 4.5, 30); } }, { passive: false });
addEventListener('keydown', e => { if ($('qr').open) return; const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k && mode === 'photo') { orbit.free = 1; fly = null; orbit.az += k[0]; orbit.tilt = clamp(orbit.tilt + k[1], 0, 1.22); e.preventDefault(); } });

// ---------- words and buttons ----------
function say(t, bad) { $('say').textContent = t; $('say').hidden = !t; $('say').classList.toggle('bad', !!bad); }
let toastT = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1500); }
function ui(m) { document.body.dataset.mode = m; $('aim').hidden = m !== 'live'; }
function mark(side) { $('sideA').setAttribute('aria-pressed', side === 0 && mode === 'photo'); $('sideB').setAttribute('aria-pressed', side === 1 && mode === 'photo'); }
const pics = [null, null]; async function demo(i) { pics[i] = pics[i] || await load(i ? PHOTO_B : PHOTO_A); await showPhoto(pics[i]); }
$('cam').onclick = startCamera; $('stop').onclick = () => stopCamera(true); $('sideA').onclick = () => demo(0); $('sideB').onclick = () => demo(1);
$('share').onclick = () => $('qr').showModal(); $('qrx').onclick = () => $('qr').close(); $('qr').onclick = e => { if (e.target === $('qr')) $('qr').close(); };      // a tap outside closes it too
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const url = URL.createObjectURL(f);
  if (f.type.startsWith('video')) { stopCamera(false); liveUrl = url; video.srcObject = null; video.src = url; video.loop = true; await goLive(); return; }
  try { await showPhoto(await load(url)); } catch (err) { say('That picture could not be opened. Try a JPEG or PNG.', true); } URL.revokeObjectURL(url);
};
say('Pouring the drinks…');
startTracker().then(() => demo(0)).then(() => requestAnimationFrame(frame)).catch(e => { console.error(e); say('Something stopped the page from loading. Reload to try again.', true); });

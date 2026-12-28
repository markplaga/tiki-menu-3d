// The part of tracking that is the same in a worker and on the main thread.
import { MenuTracker, Reference, FeatureDB, rgbaToGray } from './tracker.js';
export function createTracker({ refs, features }) {
  const R = refs.map(g => new Reference(g)), db = FeatureDB.parse(features); let live = new MenuTracker(R, db);
  return { handle(m) {
    if (m.type === 'reset') { live = new MenuTracker(R, db); return { msg: { type: 'reset' }, transfer: [] }; }
    const px = new Uint8ClampedArray(m.buf), still = m.type === 'still', t = still ? new MenuTracker(R, db, { fRatio: .75 }) : live;
    let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < px.length; i += 364) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    const gray = rgbaToGray(px, m.w, m.h); let out = t.process(gray, m.t || 0);
    if (still && out.side >= 0) for (let i = 1; i < 9; i++) { const o = t.process(gray, i / 30); if (o.side === out.side && !o.hold) out = o; else break; }      // settle the lens on a photo
    return { msg: { type: m.type, id: m.id, side: out.side, hold: !!out.hold, pose: out.pose || null, f: out.f || 0, q: out.q || 0, w: m.w, h: m.h, mean: [r / n, g / n, b / n], buf: m.buf }, transfer: [m.buf] };
  } };
}

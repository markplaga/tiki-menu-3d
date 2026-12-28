// Runs the tracker off the main thread. Pictures stay on this device.
import { createTracker } from './track-host.js';
let host = null; const early = [];
const run = m => { const r = host.handle(m); self.postMessage(r.msg, r.transfer); };
self.onmessage = e => { if (e.data.type === 'init') { host = createTracker(e.data); self.postMessage({ type: 'ready' }); early.splice(0).forEach(run); } else if (host) run(e.data); else early.push(e.data); };

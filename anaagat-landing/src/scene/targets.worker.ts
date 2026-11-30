import { buildTargets } from './targets';

// Generates the particle targets off the main thread and hands the buffers back without copying.
addEventListener('message', (e: MessageEvent<{ n: number; portrait: boolean }>) => {
  const targets = buildTargets(e.data.n, e.data.portrait, (w, h) => new OffscreenCanvas(w, h));
  postMessage(targets, { transfer: targets.map((t) => t.buffer) });
});

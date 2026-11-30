// Decides once at boot how much of the hero scene this device gets.

export type TierName = 'high' | 'mid' | 'low' | 'none';

export interface Tier {
  particles: number;
  /** Cap on devicePixelRatio. */
  dpr: number;
  /** Lines between lead nodes, and the pings that travel along them. */
  lines: boolean;
  /** Particles move away from the cursor. */
  repel: boolean;
}

export const TIERS: Record<Exclude<TierName, 'none'>, Tier> = {
  high: { particles: 40_000, dpr: 1.75, lines: true, repel: true },
  mid: { particles: 18_000, dpr: 1.5, lines: true, repel: true },
  low: { particles: 8_000, dpr: 1, lines: false, repel: false },
};

const ORDER: TierName[] = ['high', 'mid', 'low', 'none'];

/** The next tier down; the frame-time guard steps through these. */
export const lower = (tier: TierName): TierName => ORDER[ORDER.indexOf(tier) + 1] ?? 'none';

/** ?tier=high|mid|low|none forces a tier, for testing. */
export function forcedTier(): TierName | null {
  const tier = new URLSearchParams(location.search).get('tier') as TierName | null;
  return tier && ORDER.includes(tier) ? tier : null;
}

export function pickTier(): TierName {
  const forced = forcedTier();
  if (forced) return forced;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const saveData = nav.connection?.saveData === true;
  // The shaders are WebGL2. Whether a context can really be had is only known when Hero.ts asks
  // for one: creating a throwaway context here would stall start-up for everyone, to save a
  // download for the few browsers that have the API but no working GPU.
  if (!('WebGL2RenderingContext' in window)) return 'none';
  if (saveData && /2g/.test(nav.connection?.effectiveType ?? '')) return 'none';

  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory;
  const mobile = matchMedia('(max-width: 768px), (pointer: coarse)').matches;
  if (cores <= 4 || (memory !== undefined && memory <= 4) || saveData) return 'low';
  if (cores >= 8 && (memory === undefined || memory >= 8) && !mobile) return 'high';
  return 'mid';
}

/**
 * Builds the particle targets in a worker. Starts while the three.js chunk is still downloading.
 * Where a worker has no OffscreenCanvas (older Safari), the same code runs on the main thread.
 */
export function loadTargets(n: number, portrait: boolean): Promise<Float32Array[]> {
  const onMainThread = () =>
    import('./targets').then((m) =>
      m.buildTargets(n, portrait, (width, height) =>
        Object.assign(document.createElement('canvas'), { width, height }),
      ),
    );
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./targets.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Float32Array[]>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = () => {
      worker.terminate();
      onMainThread().then(resolve, reject);
    };
    worker.postMessage({ n, portrait });
  });
}

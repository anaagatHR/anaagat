import { Vector3, type Camera, type Object3D } from 'three';
import { ORBIT, SITE_ANCHORS } from './targets';

const point = new Vector3();

export interface Anchors {
  /** Call after each render. u is the scene progress, maxRx caps the orbit on narrow screens. */
  place(u: number, time: number, maxRx: number): void;
}

/**
 * Pins real DOM text to points on the particle shape: the four site labels under the Deploy icons,
 * and the five statute chips circling the Comply shield. Each frame the 3D point is projected to the
 * screen and the element is moved there.
 */
export function createAnchors(stage: HTMLElement, shape: Object3D, camera: Camera): Anchors {
  const sites = document.querySelector<HTMLElement>('[data-anchor="sites"]');
  const orbit = document.querySelector<HTMLElement>('[data-anchor="orbit"]');

  function put(
    list: HTMLElement,
    box: DOMRect,
    origin: DOMRect,
    at: (i: number, count: number) => [number, number, number],
  ): void {
    const items = list.children;
    for (let i = 0; i < items.length; i++) {
      shape.localToWorld(point.set(...at(i, items.length))).project(camera);
      // The list is a zero-size box somewhere in the pinned hero; positions are relative to it.
      const x = ((point.x + 1) / 2) * box.width + box.left - origin.left;
      const y = ((1 - point.y) / 2) * box.height + box.top - origin.top;
      (items[i] as HTMLElement).style.transform =
        `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }

  return {
    place(u, time, maxRx) {
      const showSites = sites && Math.abs(u - 2) < 0.6;
      const showOrbit = orbit && Math.abs(u - 4) < 0.7;
      if (!showSites && !showOrbit) return;
      // All reads first, then the writes.
      const box = stage.getBoundingClientRect();
      const sitesAt = showSites ? sites.getBoundingClientRect() : null;
      const orbitAt = showOrbit ? orbit.getBoundingClientRect() : null;
      if (sitesAt) put(sites!, box, sitesAt, (i) => [...SITE_ANCHORS[i]!, 0]);
      if (orbitAt) {
        const rx = Math.min(ORBIT.rx, maxRx);
        put(orbit!, box, orbitAt, (i, count) => {
          const a = time * 0.22 + (i / count) * Math.PI * 2;
          return [
            ORBIT.c[0] + Math.cos(a) * rx,
            ORBIT.c[1] + Math.sin(a) * ORBIT.ry,
            Math.sin(a) * 0.3,
          ];
        });
      }
    },
  };
}

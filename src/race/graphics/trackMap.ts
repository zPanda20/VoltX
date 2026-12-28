/** The small track map: every car as a dot in its team's colours. */
import { FLAG, sampleCar, type CarSample, type Entry, type TimelineView, type Track, type TrackPath } from 'race-manager-3d-engine';
import { makeOf } from '../../../data/makes.ts';
import type { ModeZone } from '../../../shared/street.ts';
import { esc, setClass } from './dom.ts';

export class TrackMap {
  private readonly dots: SVGGElement[];
  private readonly sample = {} as CarSample;

  constructor(host: HTMLElement, track: Track, entries: readonly Entry[], zone: ModeZone | null = null) {
    const [x0, z0, x1, z1] = track.bounds();
    // Lying down, whichever way the circuit is longer.
    const turned = z1 - z0 > x1 - x0;
    const [w, h] = turned ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
    const size = Math.max(w, h * 1.6);
    const r = size / 52;
    const pad = r * 2.4;
    const line = (path: TrackPath) => {
      let d = '';
      for (let i = 0; i < path.count; i += 3) d += `${d ? 'L' : 'M'}${path.xs[i]!.toFixed(1)} ${path.zs[i]!.toFixed(1)}`;
      return path.closed ? `${d}Z` : `${d}L${path.xs[path.count - 1]!.toFixed(1)} ${path.zs[path.count - 1]!.toFixed(1)}`;
    };
    const main = track.paths.main;
    const branches = Object.entries(track.paths).filter(([id]) => id !== 'main');
    const road = size / 44;
    // Longer than it is, or it would not show.
    const [zx, zz] = zone ? main.pointAt((zone.from + zone.to) / 2) : [0, 0];
    const [ax, az] = main.pointAt(0, -main.width);
    const [bx, bz] = main.pointAt(0, main.width);
    // Last on the grid first, so the front runners are drawn on top.
    const dots = entries
      .map((entry, i) => {
        const [a, b] = makeOf(entry.driver.team).colors;
        return `<g data-car="${i}"><circle class="ring" r="${r * 1.8}"/><circle r="${r}" fill="${esc(a)}" stroke="${esc(b)}" stroke-width="${r * 0.4}"/></g>`;
      })
      .reverse()
      .join('');
    const view = turned ? `${z0 - pad} ${-x1 - pad} ${w + 2 * pad} ${h + 2 * pad}` : `${x0 - pad} ${z0 - pad} ${w + 2 * pad} ${h + 2 * pad}`;
    host.innerHTML = `<svg viewBox="${view}" role="img" aria-label="Track map"><g${turned ? ' transform="matrix(0 -1 1 0 0 0)"' : ''}>
      <g fill="none" stroke-linejoin="round" stroke-linecap="round">
        <path class="edge" d="${line(main)}" stroke-width="${road * 1.9}"/>
        ${branches.map(([, path]) => `<path class="branch" d="${line(path)}" stroke-width="${road * 0.55}"/>`).join('')}
        <path class="road" d="${line(main)}" stroke-width="${road}"/>
        <path class="line" d="M${ax} ${az}L${bx} ${bz}" stroke-width="${road * 0.8}"/>
        ${zone ? `<circle class="zone" cx="${zx}" cy="${zz}" r="${road * 0.9}"/>` : ''}
      </g><g class="dots">${dots}</g></g></svg>`;
    this.dots = entries.map((_, i) => host.querySelector<SVGGElement>(`[data-car="${i}"]`)!);
  }

  update(view: TimelineView, t: number, onAir: number): void {
    this.dots.forEach((dot, i) => {
      const s = sampleCar(view, t, i, this.sample);
      dot.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.z.toFixed(1)})`);
      setClass(dot, 'onair', i === onAir);
      setClass(dot, 'out', (s.flags & FLAG.retired) !== 0);
    });
  }
}

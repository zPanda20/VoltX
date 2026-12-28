/** The Attack Mode zone, painted on the road: a band with chevrons that point the way the cars drive. */
import type { Track } from 'race-manager-3d-engine';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';
import type { ModeZone } from '../../shared/street.ts';

/** Half as wide as the band (m), and the steps it is made of. */
const HALF = 1.5;
const STEP = 1;
/** Metres from one chevron to the next, and how thick they are. */
const CHEVRON = { every: 6, thick: 1.6 };
const COLOR = 0xb45cff;

export function paintZone(track: Track, { from, to, side, d }: ModeZone): Group {
  const path = track.paths.main;
  const length = (((to - from) % path.length) + path.length) % path.length;
  const group = new Group();
  /** A strip across the band: each end is given by its two sides, metres into the zone. */
  const strip = (corners: [number, number][], lift: number, opacity: number) => {
    const at = corners.flatMap(([s, across]) => {
      const [x, z] = path.pointAt(from + s, side * d + across);
      return [x, track.heightAt(x, z) + lift, z];
    });
    const index: number[] = [];
    for (let i = 0; i + 3 < corners.length; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setIndex(index);
    const paint = new MeshBasicMaterial({ color: COLOR, transparent: true, opacity, side: DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    group.add(new Mesh(geometry, paint));
  };
  const band: [number, number][] = [];
  for (let s = 0; s <= length; s += STEP) band.push([s, -HALF], [s, HALF]);
  strip(band, 0.03, 0.35);
  for (let s = 0; s + CHEVRON.thick + HALF <= length; s += CHEVRON.every) {
    for (const way of [-1, 1]) strip([[s, way * HALF], [s + CHEVRON.thick, way * HALF], [s + HALF, 0], [s + HALF + CHEVRON.thick, 0]], 0.04, 0.9);
  }
  return group;
}

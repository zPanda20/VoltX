/** The safety car in the picture: an original low coupe in the series' colours, with lamps on its roof. The race knows only where it is. */
import type { Track } from 'race-manager-3d-engine';
import * as THREE from 'three';
import { FlatBuilder, type V3 } from '../../tracks/scenery/build.ts';

const PAINT = '#f2f5f7';
const VOLT = '#1fd9ff';
const DARK = '#10151d';
const GLASS = '#26313e';
const RED = '#c3202a';
const LAMP = '#ffb21e';
/** Flashes in a second. */
const FLASHES = 3;
/** Metres over which it is measured which way the road goes. */
const REACH = 1.4;

/** The body from nose to tail: [z, half width, height of the side, height of the middle]. */
const SHAPE: [number, number, number, number][] = [
  [2.3, 0.72, 0.5, 0.54], [1.95, 0.9, 0.62, 0.7], [1.1, 0.97, 0.76, 0.86], [0.2, 0.97, 0.82, 0.92], [-1.2, 0.98, 0.88, 0.96], [-1.9, 0.94, 0.9, 0.98], [-2.25, 0.86, 0.84, 0.9],
];
/** The cabin the same way: [z, half width at the foot, half width of the roof, height]. */
const CABIN: [number, number, number, number][] = [[0.95, 0.72, 0.72, 0.86], [0.1, 0.8, 0.58, 1.27], [-0.7, 0.8, 0.57, 1.27], [-1.7, 0.7, 0.66, 0.95]];
const FLOOR = 0.2;

function buildBody(): THREE.Mesh {
  const b = new FlatBuilder();
  /** The same face on both sides of the car, given for its left. */
  const both = (p: V3, q: V3, r: V3, s: V3, colour: string) => {
    b.quad(p, q, r, s, colour);
    const m = ([x, y, z]: V3): V3 => [-x, y, z];
    b.quad(m(s), m(r), m(q), m(p), colour);
  };
  for (let i = 0; i < SHAPE.length - 1; i++) {
    const [[z0, w0, h0, m0], [z1, w1, h1, m1]] = [SHAPE[i]!, SHAPE[i + 1]!];
    both([w0, FLOOR, z0], [w1, FLOOR, z1], [w1, 0.42, z1], [w0, 0.42, z0], i > 0 && i < 4 ? DARK : VOLT);
    both([w0, 0.42, z0], [w1, 0.42, z1], [w1, h1, z1], [w0, h0, z0], i >= 3 ? VOLT : PAINT);
    both([w0, h0, z0], [w1, h1, z1], [0.28, m1, z1], [0.28, m0, z0], PAINT);
    both([0.28, m0, z0], [0.28, m1, z1], [0, m1, z1], [0, m0, z0], VOLT);
  }
  for (const [at, front] of [[SHAPE[0]!, true], [SHAPE.at(-1)!, false]] as const) {
    const [z, w, h, m] = at;
    const face = (x0: number, x1: number, y0: number, y1: number, y2: number, colour: string, out = 0) => {
      const zz = z + (front ? out : -out);
      const p: V3[] = [[x0, y0, zz], [x1, y0, zz], [x1, y1, zz], [x0, y2, zz]];
      front ? b.quad(p[0]!, p[1]!, p[2]!, p[3]!, colour) : b.quad(p[1]!, p[0]!, p[3]!, p[2]!, colour);
    };
    face(-w, 0, FLOOR, m, h, front ? DARK : PAINT);
    face(0, w, FLOOR, h, m, front ? DARK : PAINT);
    for (const side of [-1, 1]) {
      const [x0, x1] = side < 0 ? [-w * 0.95, -w * 0.45] : [w * 0.45, w * 0.95];
      face(x0, x1, h - 0.13, h - 0.03, h - 0.03, front ? '#ffffff' : RED, 0.01);
    }
  }
  for (let i = 0; i < CABIN.length - 1; i++) {
    const [[z0, f0, r0, h0], [z1, f1, r1, h1]] = [CABIN[i]!, CABIN[i + 1]!];
    both([f0, 0.84, z0], [f1, 0.84, z1], [r1, h1, z1], [r0, h0, z0], GLASS);
    b.quad([r0, h0, z0], [r1, h1, z1], [-r1, h1, z1], [-r0, h0, z0], i === 1 ? PAINT : GLASS);
  }
  // The wing and its two feet.
  b.box([0, 1.12, -2.1], 0, [1.7, 0.05, 0.32], DARK);
  for (const x of [-0.6, 0.6]) b.box([x, 0.88, -2.1], 0, [0.05, 0.25, 0.22], DARK);
  const mesh = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, side: THREE.DoubleSide }));
  mesh.castShadow = true;
  return mesh;
}

export class SafetyCarView {
  readonly object = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private readonly lamps: THREE.MeshBasicMaterial[] = [];

  constructor(private readonly track: Track) {
    this.object.name = 'Safety car';
    this.object.visible = false;
    this.object.rotation.order = 'YXZ';
    this.object.add(buildBody());
    const tire = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16).rotateZ(Math.PI / 2);
    const rim = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 5).rotateZ(Math.PI / 2);
    const [black, silver] = [DARK, '#aeb6bf'].map((color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.7 }));
    for (const x of [-0.88, 0.88]) {
      for (const z of [1.38, -1.35]) {
        const wheel = new THREE.Group();
        wheel.add(new THREE.Mesh(tire, black), new THREE.Mesh(rim, silver));
        wheel.position.set(x, 0.34, z);
        this.object.add(wheel);
        this.wheels.push(wheel);
      }
    }
    const lamp = new THREE.BoxGeometry(0.44, 0.1, 0.2);
    for (const x of [-0.26, 0.26]) {
      const material = new THREE.MeshBasicMaterial({ color: LAMP });
      const mesh = new THREE.Mesh(lamp, material);
      mesh.position.set(x, 1.33, -0.3);
      this.object.add(mesh);
      this.lamps.push(material);
    }
  }

  /** @param at metres into the race, or null when it isn't out; @param lit are its lamps on? They go out in the lap it goes in */
  update(at: number | null, lit: boolean, t: number): void {
    this.object.visible = at !== null;
    if (at === null) return;
    const { main } = this.track.paths;
    const s = main.wrap(at);
    const point = (d: number): THREE.Vector3 => {
      const [x, z] = main.pointAt(main.wrap(s + d));
      return new THREE.Vector3(x, this.track.heightOn('main', main.wrap(s + d), x, z), z);
    };
    const [back, front] = [point(-REACH), point(REACH)];
    const way = front.clone().sub(back);
    this.object.position.copy(back).add(front).multiplyScalar(0.5);
    this.object.rotation.set(-Math.atan2(way.y, Math.hypot(way.x, way.z)), Math.atan2(way.x, way.z), 0);
    for (const wheel of this.wheels) wheel.rotation.x = (at / 0.34) % (2 * Math.PI);
    this.lamps.forEach((lamp, i) => lamp.color.set(lit && Math.floor(t * FLASHES * 2) % 2 === i ? LAMP : '#3a2c10'));
  }
}

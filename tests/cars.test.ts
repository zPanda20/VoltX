import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cloneCar, PLATE_ASPECT, prepareCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { carFiles, partFiles } from '../assets/cars/build/files.ts';
import { carSpec, CHASSIS, LIVERY_BOX, SIZE, WHEELS } from '../assets/cars/cars.ts';
import { CarParts, damageFrom, DamageView, loadCarParts, PARTS } from '../assets/cars/damage.ts';

const vehicle = JSON.parse(readFileSync(new URL('../config/street.json', import.meta.url), 'utf8')).vehicle;
const files = carFiles();

async function load(bytes: Uint8Array): Promise<THREE.Group> {
  const copy = new Uint8Array(bytes).buffer;
  return (await new GLTFLoader().parseAsync(copy, '')).scene;
}

test('the cars are the size the race thinks they are', () => {
  assert.deepEqual([SIZE.length, SIZE.width, SIZE.wheelbase], [vehicle.length, vehicle.width, vehicle.wheelbase]);
  // Written out again on purpose: a change here moves the wheels of every chassis.
  assert.deepEqual(WHEELS, { front: 0.71, rear: 0.69, radius: 0.33 });
  for (const side of ['length', 'width', 'height'] as const) assert.ok(LIVERY_BOX[side] >= SIZE[side], side);
});

test('every chassis has a near and a far model', () => {
  assert.deepEqual(files.map((f) => f.file).sort(), CHASSIS.flatMap((c) => [`${c}-far.glb`, `${c}.glb`]).sort());
});

for (const { chassis, detail, file, bytes, triangles } of files) {
  test(`${file} is up to date and follows the rules`, async () => {
    const saved = readFileSync(new URL(`../assets/cars/${file}`, import.meta.url));
    assert.ok(saved.equals(bytes), 'run: npx tsx assets/cars/build/main.ts');
    const [least, most] = detail === 'near' ? [2500, 3500] : [500, 800];
    assert.ok(triangles >= least && triangles <= most, `${triangles} triangles`);

    // Throws if a node or a livery material is missing.
    const { root } = prepareCar(await load(bytes), carSpec(chassis));
    const box = new THREE.Box3().setFromObject(root);
    const near = (actual: number, wanted: number, slack: number, what: string) => assert.ok(Math.abs(actual - wanted) <= slack, `${what}: ${actual}, not ${wanted}`);
    // All chassis are equally big, so the length and the width are met and not just kept under.
    near(box.max.z, SIZE.length / 2, 0.005, 'nose');
    near(box.min.z, -SIZE.length / 2, 0.005, 'tail');
    near(box.max.x, SIZE.width / 2, 0.005, 'left side');
    near(box.min.x, -SIZE.width / 2, 0.005, 'right side');
    assert.ok(box.max.y <= SIZE.height, `height ${box.max.y}`);
    for (const [name, side, end, out] of [['FL', 1, 1, WHEELS.front], ['FR', -1, 1, WHEELS.front], ['RL', 1, -1, WHEELS.rear], ['RR', -1, -1, WHEELS.rear]] as const) {
      const wheel = root.getObjectByName(`Wheel_${name}`)!;
      near(wheel.position.x, side * out, 0.001, `${name} x`);
      near(wheel.position.y, WHEELS.radius, 0.001, `${name} y`);
      near(wheel.position.z, (end * SIZE.wheelbase) / 2, 0.001, `${name} z`);
      // The furthest corner from the axle: a low-poly circle is flatter in between.
      let radius = 0;
      wheel.traverse((o) => {
        const points = (o as THREE.Mesh).geometry?.getAttribute('position');
        for (let i = 0; i < (points?.count ?? 0); i++) radius = Math.max(radius, Math.hypot(points!.getY(i), points!.getZ(i)));
      });
      near(radius, WHEELS.radius, 0.001, `${name} radius`);
    }
  });
}

test('number plates lie flat on the paint', async () => {
  for (const { chassis, detail, bytes } of files) {
    if (detail === 'far') continue;
    const spec = carSpec(chassis);
    const { root } = prepareCar(await load(bytes), spec);
    for (const plate of spec.plates) {
      const out = new THREE.Vector3(...plate.normal).normalize();
      const right = new THREE.Vector3(...plate.up).cross(out).normalize();
      const up = out.clone().cross(right);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
        const corner = new THREE.Vector3(...plate.center).addScaledVector(right, (u * plate.width) / 2).addScaledVector(up, (v * plate.width) / PLATE_ASPECT / 2);
        const [hit] = new THREE.Raycaster(corner.addScaledVector(out, 0.1), out.clone().negate()).intersectObject(root, true);
        assert.ok(hit, `${chassis} ${plate.name}: nothing under a corner`);
        const name = ((hit.object as THREE.Mesh).material as THREE.Material).name;
        assert.ok(name in spec.livery, `${chassis} ${plate.name}: lies on ${name}`);
        // The engine puts a plate 4 mm above its spot, so nothing may stick out further than that.
        const below = hit.distance - 0.1;
        assert.ok(below > -0.004 && below < 0.012, `${chassis} ${plate.name}: ${(below * 1000).toFixed(1)} mm above the paint`);
      }
    }
  }
});

/** Square meters of one material. */
function area(points: readonly (readonly [number, number, number])[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3).map((p) => new THREE.Vector3(...p)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
}

for (const { chassis, file, bytes, nodes } of partFiles()) {
  const whole = files.find((f) => f.chassis === chassis && f.detail === 'near')!;

  test(`${file} is up to date and is the same car`, () => {
    const saved = readFileSync(new URL(`../assets/cars/${file}`, import.meta.url));
    assert.ok(saved.equals(bytes), 'run: npm run cars');
    assert.deepEqual(nodes.map((n) => n.name).filter((name) => !name.startsWith('under_')), ['Core', ...PARTS]);
    // Everything the pieces add is dark or metal: the paint is all there, and none of it twice.
    const body = whole.nodes.find((n) => n.name === 'Body')!.part;
    for (const paint of ['Paint', 'Paint2']) {
      const [one, all] = [area(body.faces.get(paint)!), nodes.reduce((sum, { part }) => sum + area(part.faces.get(paint) ?? []), 0)];
      assert.ok(Math.abs(one - all) < 1e-3, `${paint}: ${one} m² on the whole car, ${all} m² on the pieces`);
    }
  });

  test(`the ${chassis} shows its damage and is repaired`, async () => {
    const template = prepareCar(await load(whole.bytes), carSpec(chassis));
    // What a RaceCar does, but for the numbers: there is no page here to draw them on.
    const liveries = Object.fromEntries(Object.entries(template.liveryMaterials).map(([name, m]) => [name, m.clone()]));
    const car = { object: cloneCar(template, liveries).root };
    const view = new DamageView(car, await loadCarParts(new Uint8Array(bytes).buffer));
    const body = car.object.getObjectByName('Body')!;
    const geometries = () => {
      const found: THREE.BufferGeometry[] = [];
      body.traverse((o) => { if (o instanceof THREE.Mesh) found.push(o.geometry); });
      return found;
    };
    const size = () => new THREE.Box3().setFromObject(car.object, true);
    const [before, box] = [geometries(), size()];

    view.show({ nose: 2 });
    assert.ok(size().max.z < box.max.z - 0.15, 'the nose is still there');
    view.show({ tail: 2, coverRL: 2, coverRR: 2 });
    assert.ok(size().min.z > box.min.z + 0.1, 'the tail is still there');
    assert.ok(size().max.z === box.max.z, 'the nose is not back');

    for (const part of PARTS) {
      view.show({ [part]: 1 });
      const bent = car.object.getObjectByName(`Bent_${part}`)!;
      assert.ok(bent.visible, part);
      const low = new THREE.Box3().setFromObject(bent, true).min.y;
      assert.ok(low > 0, `${part} hangs ${low} m under the road`);
      bent.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const material = o.material as THREE.Material;
        if (material.name in liveries) assert.equal(material, liveries[material.name], `${part} doesn't wear the car's livery`);
      });
    }

    view.show({});
    assert.deepEqual(geometries().map((g, i) => g === before[i]), before.map(() => true), 'a repaired car is drawn as a whole one');
    for (const part of PARTS) assert.equal(car.object.getObjectByName(`Bent_${part}`)!.visible, false, part);
  });
}

test('pieces with materials of their own', async () => {
  const { bytes } = files.find((f) => f.file === 'arrow.glb')!;
  const template = prepareCar(await load(bytes), carSpec('arrow'));
  const pieces = async () => load(partFiles()[0]!.bytes);
  const helmet = (root: THREE.Object3D) => {
    const found: THREE.Mesh[] = [];
    root.traverse((o) => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === 'Helmet') found.push(o); });
    return found[0]!;
  };

  // Only the tail has this material: without the tail, nothing of it is drawn.
  const scene = await pieces();
  scene.getObjectByName('tail')!.add(helmet(scene));
  const car = { object: cloneCar(template, {}).root };
  const view = new DamageView(car, new CarParts(scene));
  const drawn = helmet(car.object.getObjectByName('Body')!);
  view.show({ tail: 2 });
  assert.equal(drawn.visible, false);
  view.show({ nose: 2 });
  assert.equal(drawn.visible, true);
  view.show({});
  assert.equal(drawn.visible, true);

  // A material that the whole car lacks can't be drawn.
  const odd = await pieces();
  helmet(odd).material = new THREE.MeshStandardMaterial({ name: 'Chrome' });
  assert.throws(() => new DamageView(car, new CarParts(odd)), /Chrome/);
});

test('the damage channel is read in the order of the parts', () => {
  assert.deepEqual(damageFrom(0), { nose: 0, coverFL: 0, coverFR: 0, coverRL: 0, coverRR: 0, tail: 0 });
  assert.deepEqual(damageFrom(2 + 1 * 4 + 2 * 1024), { nose: 2, coverFL: 1, coverFR: 0, coverRL: 0, coverRR: 0, tail: 2 });
});

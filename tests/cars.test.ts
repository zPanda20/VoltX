import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PLATE_ASPECT, prepareCar } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { carFiles } from '../assets/cars/build/files.ts';
import { carSpec, CHASSIS, LIVERY_BOX, SIZE, WHEELS } from '../assets/cars/cars.ts';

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

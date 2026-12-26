import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Stage } from 'race-manager-3d-engine/render';
import * as THREE from 'three';
import { cameraSpots } from '../src/viewer/cameras.ts';
import { buildMonaco } from '../tracks/scenery/monaco.ts';

test('no camera at Monaco films only a wall', () => {
  const world = buildMonaco();
  const { track } = world;
  const { main } = track.paths;
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  world.group.updateMatrixWorld(true);
  world.group.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  const camera = new THREE.PerspectiveCamera();
  const ray = new THREE.Raycaster();
  for (const spot of cameraSpots(world)) {
    camera.position.set(spot.x, spot.y, spot.z);
    const cover = [...spot.cover.main!].flatMap((sees, i, all) => (sees ? [(i * main.length) / all.length] : []));
    // One clear look will do, from up to a dozen spread over what it should see.
    const every = Math.ceil(cover.length / 12);
    const looks = cover.filter((_, i) => i % every === 0);
    const clear = looks.some((s) => {
      const [x, z] = main.pointAt(s);
      const y = track.heightOn('main', s, x, z);
      // The roof of the tunnel fades for a camera above it.
      world.afterCamera({ camera } as Stage, { car: { x, y, z }, flying: false, cut: true, seconds: 1 });
      const way = new THREE.Vector3(x, y + 0.8, z).sub(camera.position);
      ray.far = way.length() - 1.5;
      ray.set(camera.position, way.normalize());
      return !ray.intersectObjects(meshes, false).some(({ object }) => ((object as THREE.Mesh).material as THREE.Material).opacity > 0.5);
    });
    assert.ok(clear || !looks.length, spot.id);
  }
});

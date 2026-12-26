import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import * as THREE from 'three';
import { createRace, createRaceContext, initPhysics, step, Track } from 'race-manager-3d-engine';
import { buildCameraSpots, trackWorld } from 'race-manager-3d-engine/director';
import { street } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { PARC } from '../tracks/parc.ts';
import { buildParc } from '../tracks/scenery/parc.ts';

before(initPhysics);

for (const [id, { def, credits }] of Object.entries(PARC)) {
  test(`${id}: 24 grid slots, a pit lane, and scenery that leaves the road where the race has it`, () => {
    const race = new Track(def);
    assert.equal(race.gridSlots().length, 24);
    assert.ok(race.paths.pit);
    assert.ok(credits.length > 0);
    const scene = buildParc(def);
    for (const name of ['Ground', 'Land', 'PitLane']) assert.ok(scene.group.getObjectByName(name), name);
    for (let s = 0; s < race.lapLength; s += 7) {
      const [x, z] = race.paths.main.pointAt(s);
      assert.ok(Math.abs(scene.track.heightAt(x, z) - race.heightAt(x, z)) < 0.05, `height at ${s}`);
    }
    assert.ok(buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids)).length > 0);
  });

  test(`${id}: 24 cars race a lap under VoltX's rules`, () => {
    const race = createRace(createRaceContext(new Track(def), street), standInSetup(1, 1), { frames: 'none' });
    while (!race.finished && race.tick < 60 * 600) step(race);
    assert.ok(race.finished);
    assert.ok(race.cars.filter((c) => c.finished).length >= 20, 'most of the field finishes');
  });
}

test('no TV camera at Parc Fermé\'s circuits stands inside a wall or a building', () => {
  const blind: string[] = [];
  for (const [id, { def }] of Object.entries(PARC)) {
    const scene = buildParc(def);
    scene.group.updateMatrixWorld(true);
    // Fences, people and tyres are things a camera is meant to look past.
    const walls: THREE.Object3D[] = scene.group.children.filter((o) => o.name !== 'Land');
    for (const spot of buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids))) {
      const eye = new THREE.Vector3(spot.x, spot.y, spot.z);
      const ray = new THREE.Raycaster(eye, new THREE.Vector3(spot.aimX, spot.aimY, spot.aimZ).sub(eye).normalize(), 0, 6);
      const hit = ray.intersectObjects(walls, true).find((h) => !/^(Fence|Crowd|TyreWalls)$/.test(h.object.name) && !/^(Fence|Crowd|TyreWalls)$/.test(h.object.parent?.name ?? ''));
      if (hit) blind.push(`${id} ${spot.id}: ${hit.object.name || hit.object.parent?.name}, ${hit.distance.toFixed(1)} m`);
    }
  }
  assert.deepEqual(blind, []);
});

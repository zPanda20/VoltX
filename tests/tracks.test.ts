import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { barriersOf, createRace, createRaceContext, initPhysics, raceChecksum, step, Track, type RulesPlugin } from 'race-manager-3d-engine';
import { buildCameraSpots, REACH, trackWorld } from 'race-manager-3d-engine/director';
import { street } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../tracks/index.ts';
import { buildTempelhof, wallRoom } from '../tracks/scenery/tempelhof.ts';
import { buildBern } from '../tracks/scenery/bern.ts';
import { buildMonaco } from '../tracks/scenery/monaco.ts';
import * as THREE from 'three';
import { startLightLegs } from '../tracks/scenery/roadside.ts';

before(initPhysics);

test('Monaco is the full lap with 24 grid slots, a pit lane and real hills', () => {
  const track = new Track(monaco);
  assert.ok(Math.abs(track.lapLength - 3337) < 15, `lap ${track.lapLength}`);
  assert.equal(track.gridSlots().length, 24);
  assert.ok(track.paths.pit);
  const heights = Array.from({ length: 667 }, (_, i) => {
    const [x, z] = track.paths.main.pointAt(i * 5);
    return track.heightOn('main', i * 5, x, z);
  });
  const range = Math.max(...heights) - Math.min(...heights);
  assert.ok(range > 40 && range < 44, `height range ${range}`);
});

test('the scenery builds, and leaves the road at the height the race has it', () => {
  const scene = buildMonaco();
  const race = new Track(monaco);
  for (const name of ['Ground', 'Roof', 'Sea', 'City', 'Streets', 'Roadside', 'PitLane'])
    assert.ok(scene.group.getObjectByName(name), name);
  for (let s = 0; s < race.lapLength; s += 7) {
    const [x, z] = race.paths.main.pointAt(s);
    assert.ok(Math.abs(scene.track.heightAt(x, z) - race.heightAt(x, z)) < 0.05, `height at ${s}`);
  }
  assert.ok(buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids)).length > 0);
});

test('both legs of the start lights are clear of every road', () => {
  const track = new Track(monaco);
  const { s, left, right } = startLightLegs(track);
  for (const lateral of [left, right]) {
    const [x, z] = track.paths.main.pointAt(s, lateral);
    for (const id of track.routes) {
      const road = track.paths[id]!;
      const at = road.project(x, z);
      // The legs are 0.36 m thick.
      assert.ok(at.dist > road.halfAt(at.s) + 0.18, `${id}: ${at.dist.toFixed(2)} m from its middle`);
    }
  }
});

test('24 cars get round Monaco, the same way every time', () => {
  const ctx = createRaceContext(new Track(monaco), street);
  const run = () => {
    const race = createRace(ctx, standInSetup(1, 2), { frames: 'none' });
    while (!race.finished && race.tick < 60 * 900) step(race);
    return race;
  };
  const first = run();
  assert.ok(first.finished);
  assert.ok(first.cars.filter((c) => c.finished).length >= 20, 'most of the field finishes');
  assert.equal(raceChecksum(run()), raceChecksum(first));
});

const BOTH_WAYS = [tempelhof, tempelhofClockwise];

test('Tempelhof is the same flat lap both ways round, with 24 grid slots and a pit lane', () => {
  const [one, other] = BOTH_WAYS.map((def) => new Track(def)) as [Track, Track];
  for (const track of [one, other]) {
    assert.ok(Math.abs(track.lapLength - 2340) < 3, `lap ${track.lapLength}`);
    assert.equal(track.gridSlots().length, 24);
    assert.ok(track.paths.pit);
    assert.equal(Math.max(...track.gridSlots().map((slot) => Math.abs(track.heightAt(slot.x, slot.z)))), 0);
  }
  const back = other.paths.main;
  for (let s = 0; s < one.lapLength; s += 25) {
    const at = back.project(...one.paths.main.pointAt(s));
    assert.ok(at.dist < 0.3, `the other way is ${at.dist.toFixed(2)} m off at ${s}`);
    const [a, b] = [one.paths.main.sample(s), back.sample(at.s)];
    assert.ok(a.tx * b.tx + a.tz * b.tz < -0.99, `same direction at ${s}`);
  }
});

test('Tempelhof\'s scenery builds both ways, clear of the road, with cameras', () => {
  for (const def of BOTH_WAYS) {
    const scene = buildTempelhof(def);
    for (const name of ['Ground', 'Land', 'Roadside', 'PitLane', 'Tempelhof', 'Terminal', 'Paddock', 'Horizon', 'Crowd', 'Fence', 'TyreWalls'])
      assert.ok(scene.group.getObjectByName(name), name);
    assert.ok(buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids)).length > 0);
    // The walls never come inside the road, where the race lets cars go. Beside the pit lane they stand at its edge.
    const { main } = scene.track.paths;
    const barriers = barriersOf(scene.track, wallRoom);
    for (let i = 0; i < main.count; i++) assert.ok(Math.min(barriers.left[i]!, barriers.right[i]!) > main.halves[i]! - 0.01, `${def.id} at ${i}`);
  }
});

/**
 * Just enough of a pit stop to try the lane: every car comes in at the end of lap 1, all at once, stands for
 * two seconds in its team's box and drives out. The real rules are Core's and don't exist yet.
 */
function stopOnce(): RulesPlugin<{ work: number; stopped: boolean }> {
  const base = street as unknown as RulesPlugin<{ work: number; stopped: boolean }>;
  const boxes = (track: Track) => track.def.data!.pitBoxes as { from: number; spacing: number; side: number };
  const limit = (track: Track) => track.def.data!.pitLimit as { from: number; to: number };
  return {
    ...base,
    // Only the car and the road of the real rules: these trial cars have no energy, no parts and no stops of their own.
    beforeTick: undefined,
    onContact: undefined,
    mayPass: () => false,
    channels: [],
    channelValues: undefined,
    result: undefined,
    branches: { pit: { decideAt: 500, lineUpAt: 180, catches: false } },
    setupCar: (context) => ({ ...base.setupCar(context), ext: { work: 2, stopped: false } }),
    canTakeBranch: () => true,
    takeBranch: (_race, car) => car.lap === 1 && !car.ext.stopped,
    drive(race, car, target) {
      if (car.path !== 'pit') {
        if (car.path === 'main' && car.branch === 'pit' && car.branchLap === car.lap) {
          const toLimit = race.track.branch('pit')!.out.mainS - car.s + limit(race.track).from;
          if (toLimit > 0) target.v = Math.min(target.v, race.brakingSpeed(car, toLimit, 16));
        }
        return;
      }
      const { from, to } = limit(race.track);
      if (car.s < to) target.v = Math.min(target.v, race.brakingSpeed(car, from - car.s, 16));
      if (car.s < from || car.s > to || car.ext.stopped) return;
      const { from: first, spacing, side } = boxes(race.track);
      const box = first + (car.idx >> 1) * spacing;
      target.follow = false;
      target.d = car.s > box - 12 ? side : 0;
      target.v = Math.min(target.v, car.s > box - 0.3 ? 0 : Math.max(1.5, race.brakingSpeed(car, box - car.s)));
      if (Math.abs(box - car.s) < 12) car.phaseT = Math.max(car.phaseT, 0.1);
      car.parked = car.v < 0.5 && Math.abs(box - car.s) < 9;
      if (car.v < 0.2 && Math.abs(box - car.s) < 1) car.ext.work -= 1 / 60;
      if (car.ext.work <= 0) {
        car.ext.stopped = true;
        car.parked = false;
      }
    },
  };
}

test('no TV camera at Tempelhof or Bern films through the debris fence right in front of its lens', () => {
  for (const def of [...BOTH_WAYS, bern]) {
    const scene = def === bern ? buildBern() : buildTempelhof(def);
    const fences: THREE.Object3D[] = [];
    scene.group.traverse((o) => void (o.name === 'Fence' && fences.push(o)));
    assert.ok(fences.length > 0);
    const { main } = scene.track.paths;
    for (const spot of buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids))) {
      const eye = new THREE.Vector3(spot.x, spot.y, spot.z);
      // Towards cars anywhere within reach of it.
      for (let s = 0; s < main.length; s += 5) {
        const [x, z] = main.pointAt(s);
        const car = new THREE.Vector3(x, scene.track.heightAt(x, z) + 0.6, z);
        if (car.distanceTo(eye) > REACH) continue;
        const ray = new THREE.Raycaster(eye, car.sub(eye).normalize(), 0, 3);
        assert.equal(ray.intersectObjects(fences).length, 0, `${def.id} ${spot.id}: fence in front, filming ${s} m`);
      }
    }
  }
});

test('24 cars all use the pit lane and finish at Tempelhof, both ways round', () => {
  for (const def of BOTH_WAYS) {
    const race = createRace(createRaceContext(new Track(def), stopOnce()), standInSetup(1, 3), { frames: 'none' });
    while (!race.finished && race.tick < 60 * 900) step(race);
    assert.equal(race.cars.filter((c) => c.ext.stopped).length, 24, `${def.id}: cars that stopped in their box`);
    assert.equal(race.cars.filter((c) => c.finished && c.path === 'main').length, 24, `${def.id}: cars that finished`);
  }
});

test('24 cars race Tempelhof both ways under VoltX\'s rules, the same way every time', () => {
  for (const def of BOTH_WAYS) {
    const ctx = createRaceContext(new Track(def), street);
    const run = () => {
      const race = createRace(ctx, standInSetup(1, 3), { frames: 'none' });
      while (!race.finished && race.tick < 60 * 900) step(race);
      return race;
    };
    const first = run();
    assert.ok(first.finished, def.id);
    assert.ok(first.cars.filter((c) => c.finished).length >= 22, `${def.id}: most of the field finishes`);
    assert.equal(raceChecksum(run()), raceChecksum(first));
  }
});

test('Bern is the 2019 lap with its real hills, 24 grid slots well before the finish line, and a pit lane', () => {
  const track = new Track(bern);
  assert.ok(Math.abs(track.lapLength - 2716) < 5, `lap ${track.lapLength}`);
  assert.equal(track.gridSlots().length, 24);
  assert.ok(track.paths.pit);
  const heights = Array.from({ length: 543 }, (_, i) => track.heightOn('main', i * 5, ...track.paths.main.pointAt(i * 5)));
  const range = Math.max(...heights) - Math.min(...heights);
  assert.ok(range > 55 && range < 58, `height range ${range}`);
});

test('Bern\'s scenery builds, clear of the road, and leaves the road at the height the race has it', () => {
  const scene = buildBern();
  const race = new Track(bern);
  for (const name of ['Ground', 'Land', 'City', 'Streets', 'Roadside', 'PitLane', 'Trackside', 'Trees', 'Crowd', 'Fence', 'Boards', 'TyreWalls'])
    assert.ok(scene.group.getObjectByName(name), name);
  for (let s = 0; s < race.lapLength; s += 7) {
    const [x, z] = race.paths.main.pointAt(s);
    assert.ok(Math.abs(scene.track.heightAt(x, z) - race.heightAt(x, z)) < 0.05, `height at ${s}`);
  }
  const { main } = scene.track.paths;
  const barriers = barriersOf(scene.track, wallRoom);
  for (let i = 0; i < main.count; i++) assert.ok(Math.min(barriers.left[i]!, barriers.right[i]!) > main.halves[i]! - 0.01, `at ${i}`);
  assert.ok(buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids)).length > 0);
});

test('24 cars all use the pit lane and finish at Bern', () => {
  // Contact can retire a car on any circuit. This seed has no retirement, so all 24 are seen to the flag.
  const race = createRace(createRaceContext(new Track(bern), stopOnce()), standInSetup(2, 3), { frames: 'none' });
  while (!race.finished && race.tick < 60 * 900) step(race);
  assert.equal(race.cars.filter((c) => c.state === 'retired').length, 0, 'cars that retired');
  assert.equal(race.cars.filter((c) => c.ext.stopped).length, 24, 'cars that stopped in their box');
  assert.equal(race.cars.filter((c) => c.finished && c.path === 'main').length, 24, 'cars that finished');
});

test('24 cars race Bern under VoltX\'s rules, the same way every time', () => {
  const ctx = createRaceContext(new Track(bern), street);
  const run = () => {
    const race = createRace(ctx, standInSetup(1, 3), { frames: 'none' });
    while (!race.finished && race.tick < 60 * 900) step(race);
    return race;
  };
  const first = run();
  assert.ok(first.finished);
  assert.ok(first.cars.filter((c) => c.finished).length >= 22, 'most of the field finishes');
  assert.equal(raceChecksum(run()), raceChecksum(first));
});

test('no TV camera at Bern stands inside a building', () => {
  const scene = buildBern();
  scene.group.updateMatrixWorld(true);
  // Fences, people and tyres are things a camera is meant to look past.
  const walls = scene.group.children.filter((o) => !['Fence', 'Crowd', 'TyreWalls'].includes(o.name));
  for (const spot of buildCameraSpots(scene.track, trackWorld(scene.track, scene.solids))) {
    const eye = new THREE.Vector3(spot.x, spot.y, spot.z);
    const aim = new THREE.Vector3(spot.aimX, spot.aimY, spot.aimZ);
    const ray = new THREE.Raycaster(eye, aim.sub(eye).normalize(), 0, 2);
    assert.equal(ray.intersectObjects(walls, true).length, 0, `${spot.id}: a wall right in front of the lens`);
  }
});

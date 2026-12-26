import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, step, Track } from 'race-manager-3d-engine';
import { buildCameraSpots, trackWorld } from 'race-manager-3d-engine/director';
import { street } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { monaco } from '../tracks/index.ts';
import { buildMonaco } from '../tracks/scenery/monaco.ts';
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

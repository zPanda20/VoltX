import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createRace, createRaceContext, initPhysics, step, Track } from 'race-manager-3d-engine';
import { street } from '../rules/street/index.ts';
import { standInSetup } from '../src/viewer/standIn.ts';
import { test as testTrack } from '../tracks/index.ts';

before(initPhysics);

/** Each bend of the lap that is tighter than 70 m: where it starts and ends, and its smallest radius. */
function corners(track: Track) {
  const found: { from: number; to: number; radius: number }[] = [];
  const { ks, ss } = track.paths.main;
  let open: (typeof found)[number] | undefined;
  ks.forEach((k, i) => {
    const radius = 1 / Math.abs(k);
    if (radius > 70) open = undefined;
    else if (!open) found.push((open = { from: ss[i]!, to: ss[i]!, radius }));
    else [open.to, open.radius] = [ss[i]!, Math.min(open.radius, radius)];
  });
  return found;
}

test('the test track is flat, about 2.2 km, with two heavy braking zones and one tight section', () => {
  const track = new Track(testTrack);
  assert.equal(testTrack.id, 'test');
  assert.ok(Math.abs(track.lapLength - 2200) < 100, `lap ${track.lapLength}`);
  const all = corners(track);
  // Two straights of 400 to 500 m, each into a slow corner. The first one runs over the start line.
  const heavy = all.filter((c, i) => {
    const before = i ? c.from - all[i - 1]!.to : c.from + track.lapLength - all.at(-1)!.to;
    return before >= 400 && before <= 500;
  });
  assert.equal(heavy.length, 2, JSON.stringify(all));
  for (const c of heavy) assert.ok(c.radius >= 15 && c.radius <= 20, `radius ${c.radius}`);

  const halves = Array.from({ length: Math.floor(track.lapLength) }, (_, s) => track.paths.main.halfAt(s));
  assert.equal(Math.max(...halves), 6);
  assert.equal(Math.min(...halves), 5);
  const narrow = halves.filter((h) => h === 5).length;
  assert.ok(narrow > 150 && narrow < 300, `${narrow} m at 10 m wide`);
});

test('its grid is on the straight behind the line, and its pit lane has a box for each team', () => {
  const track = new Track(testTrack);
  const slots = track.gridSlots();
  assert.equal(slots.length, 24);
  for (const { x, z, tx } of slots) {
    assert.ok(x < 0 && Math.abs(z) < 4 && tx > 0.999, `slot at ${x}, ${z}`);
    assert.ok(track.paths.main.project(x, z).s > track.lapLength - 160, 'clear of the last corner');
  }
  const { pitBoxes } = testTrack.data as { pitBoxes: { from: number; spacing: number; count: number } };
  assert.equal(pitBoxes.count, 12);
  const pit = track.paths.pit!;
  // Every box is beside the straight part of the lane, clear of the racing road.
  for (let i = 0; i < pitBoxes.count; i++) {
    const [x, z] = pit.pointAt(pitBoxes.from + i * pitBoxes.spacing);
    assert.ok(track.paths.main.project(x, z).dist > 14.9, `box ${i + 1}`);
  }
});

test('24 cars race to the flag on the test track', () => {
  const race = createRace(createRaceContext(new Track(testTrack), street), standInSetup(1, 3), { frames: 'none' });
  while (!race.finished && race.tick < 60 * 600) step(race);
  assert.ok(race.finished);
  assert.ok(race.cars.filter((c) => c.finished).length >= 20, 'most of the field finishes');
});
